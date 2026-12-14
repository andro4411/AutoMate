# AutoMate Geo Sync local coordinator (Windows PowerShell 5.1+).
$ErrorActionPreference = 'Stop'
$port = 32189
$root = Join-Path $env:LOCALAPPDATA 'AutoMate\GeoSync'
$statePath = Join-Path $root 'leases.json'
New-Item -ItemType Directory -Force -Path $root | Out-Null
$mutex = New-Object System.Threading.Mutex($false, 'Local\AutoMateGeoSyncCoordinator')
if (-not $mutex.WaitOne(0)) { exit 0 }

function Read-Leases {
  if (-not (Test-Path $statePath)) { return @() }
  try { $saved = Get-Content -LiteralPath $statePath -Raw -Encoding UTF8 | ConvertFrom-Json; return @($saved.leases) }
  catch { return @() }
}
function Save-Leases([object[]]$leases) {
  $tmp = $statePath + '.tmp'
  $json = @{ version = 1; leases = @($leases) } | ConvertTo-Json -Depth 8
  [System.IO.File]::WriteAllText($tmp, $json, (New-Object System.Text.UTF8Encoding($false)))
  Move-Item -LiteralPath $tmp -Destination $statePath -Force
}
function Send-Http($stream, [int]$status, [string]$reason, [string]$body, [string]$origin) {
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($body)
  $crlf = [string][char]13 + [char]10
  $headers = "HTTP/1.1 $status $reason$crlf" +
    "Content-Type: application/json; charset=utf-8$crlf" +
    "Content-Length: $($bytes.Length)$crlf" +
    "Connection: close$crlf" +
    "Cache-Control: no-store$crlf"
  if ($origin -match '^chrome-extension://[a-p]{32}$') {
    $headers += "Access-Control-Allow-Origin: $origin$crlf" + "Vary: Origin$crlf"
  }
  $headers += "Access-Control-Allow-Methods: POST, OPTIONS$crlf" +
    "Access-Control-Allow-Headers: Content-Type$crlf" +
    "Access-Control-Allow-Private-Network: true$crlf$crlf"
  $headBytes = [System.Text.Encoding]::ASCII.GetBytes($headers)
  $stream.Write($headBytes, 0, $headBytes.Length)
  if ($bytes.Length -gt 0) { $stream.Write($bytes, 0, $bytes.Length) }
  $stream.Flush()
}
function Handle-Request([string]$method, [string]$path, [string]$origin, [string]$body) {
  if ($origin -and $origin -notmatch '^chrome-extension://[a-p]{32}$') {
    return @{ status = 403; reason = 'Forbidden'; body = @{ ok = $false; error = 'Only browser extensions may use this local service.' } }
  }
  if ($method -eq 'OPTIONS') { return @{ status = 204; reason = 'No Content'; body = @{} } }
  if ($method -ne 'POST' -or $path -ne '/api') {
    return @{ status = 404; reason = 'Not Found'; body = @{ ok = $false; error = 'Unknown endpoint.' } }
  }
  $request = $body | ConvertFrom-Json
  $now = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  $leases = @(Read-Leases | Where-Object { [int64]$_.expiresAt -gt $now })
  $result = @{ ok = $true }
  switch ([string]$request.operation) {
    'health' {
      $result.service = 'AutoMate Geo Sync Coordinator'
      $result.activeLeases = $leases.Count
    }
    'reserve' {
      $profileId = [string]$request.profileId
      $resourceKey = [string]$request.resourceKey
      if ($profileId.Length -lt 16 -or $profileId.Length -gt 100 -or $resourceKey.Length -lt 5 -or $resourceKey.Length -gt 512) { throw 'Invalid profile or resource identifier.' }
      $conflict = $leases | Where-Object { $_.resourceKey -eq $resourceKey -and $_.profileId -ne $profileId } | Select-Object -First 1
      if ($conflict) {
        $result.ok = $false
        $result.busy = $true
        $result.error = 'This proxy or exit IP is already reserved by another browser profile.'
      } else {
        $lease = $leases | Where-Object { $_.resourceKey -eq $resourceKey -and $_.profileId -eq $profileId } | Select-Object -First 1
        if ($lease) { $lease.expiresAt = $now + 180000 }
        else {
          $lease = @{ leaseId = [Guid]::NewGuid().ToString('N'); profileId = $profileId; resourceKey = $resourceKey; expiresAt = $now + 180000 }
          $leases += $lease
        }
        $result.leaseId = $lease.leaseId
        $result.expiresAt = $lease.expiresAt
      }
    }
    'heartbeat' {
      $lease = $leases | Where-Object { $_.leaseId -eq [string]$request.leaseId -and $_.profileId -eq [string]$request.profileId } | Select-Object -First 1
      if ($lease) { $lease.expiresAt = $now + 180000; $result.expiresAt = $lease.expiresAt }
      else { $result.ok = $false; $result.error = 'The proxy reservation expired or no longer belongs to this profile.' }
    }
    'release' {
      $leaseId = [string]$request.leaseId
      $before = $leases.Count
      $leases = @($leases | Where-Object { -not ($_.leaseId -eq $leaseId -and $_.profileId -eq [string]$request.profileId) })
      $result.released = ($leases.Count -lt $before)
    }
    default { throw 'Unsupported coordinator operation.' }
  }
  Save-Leases $leases
  return @{ status = 200; reason = 'OK'; body = $result }
}

$listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $port)
try {
  $listener.Start()
  while ($true) {
    $client = $listener.AcceptTcpClient()
    $stream = $null
    $origin = ''
    try {
      $stream = $client.GetStream()
      $stream.ReadTimeout = 5000
      $header = New-Object System.Collections.Generic.List[byte]
      $ending = 0
      while ($header.Count -lt 16384 -and $ending -lt 4) {
        $b = $stream.ReadByte()
        if ($b -lt 0) { break }
        $header.Add([byte]$b)
        if (($ending -eq 0 -or $ending -eq 2) -and $b -eq 13) { $ending++ }
        elseif (($ending -eq 1 -or $ending -eq 3) -and $b -eq 10) { $ending++ }
        else { $ending = if ($b -eq 13) { 1 } else { 0 } }
      }
      $headerText = [System.Text.Encoding]::ASCII.GetString($header.ToArray())
      $crlf = [string][char]13 + [char]10
      $first = $headerText.Split($crlf)[0] -split ' '
      $method = if ($first.Count -gt 0) { $first[0] } else { '' }
      $path = if ($first.Count -gt 1) { $first[1] } else { '' }
      $originMatch = [regex]::Match($headerText, '(?im)^Origin:\s*(.+?)\r?$')
      $origin = if ($originMatch.Success) { $originMatch.Groups[1].Value.Trim() } else { '' }
      $lengthMatch = [regex]::Match($headerText, '(?im)^Content-Length:\s*(\d+)')
      $length = if ($lengthMatch.Success) { [int]$lengthMatch.Groups[1].Value } else { 0 }
      if ($length -gt 65536) { throw 'Request body is too large.' }
      $bodyBytes = New-Object byte[] $length
      $offset = 0
      while ($offset -lt $length) {
        $read = $stream.Read($bodyBytes, $offset, $length - $offset)
        if ($read -le 0) { break }
        $offset += $read
      }
      if ($offset -ne $length) { throw 'Incomplete request body.' }
      $body = [System.Text.Encoding]::UTF8.GetString($bodyBytes)
      $response = Handle-Request $method $path $origin $body
      $responseBody = ConvertTo-Json -InputObject $response.body -Depth 8 -Compress
      Send-Http $stream $response.status $response.reason $responseBody $origin
    } catch {
      try {
        $msg = ConvertTo-Json -InputObject @{ ok = $false; error = $_.Exception.Message } -Compress
        Send-Http $stream 400 'Bad Request' $msg $origin
      } catch {}
    } finally {
      if ($stream) { $stream.Dispose() }
      $client.Close()
    }
  }
} finally {
  $listener.Stop()
  $mutex.ReleaseMutex()
  $mutex.Dispose()
}
