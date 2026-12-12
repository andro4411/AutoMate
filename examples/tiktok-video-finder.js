/**
 * TikTok Video Finder for AutoMate Script Runner
 *
 * This is an AutoMate-native version of the Playwright script.
 * It resumes automatically after the For You -> profile navigation.
 *
 * Start it on any TikTok page while logged in if TikTok requires login.
 */

const username = "walker.enigma"; // username without @

// These limits are deliberately conservative. Increase them if needed,
// but very large values can keep the browser task running for a long time.
const emptyScrollLimit = 40;
const maxFeedScrolls = 120;
const maxProfileScrolls = 120;
const scrollDelayMs = 1000;

const target = username.trim().replace(/^@/, "").toLowerCase();
if (!target) {
  automate.log("ERROR: Set a TikTok username at the top of the script.");
  return;
}

const state = automate.state && typeof automate.state === "object"
  ? automate.state
  : { stage: "feed", found: [], feedScrolls: 0, profileScrolls: 0 };

const found = new Set(Array.isArray(state.found) ? state.found : []);
const profileUrl = "https://www.tiktok.com/@" + encodeURIComponent(target);

function collectVideos() {
  const links = automate.findAll('a[href*="/video/"]');
  let added = 0;

  for (const anchor of links) {
    try {
      const url = new URL(anchor.href, location.href);
      const match = url.pathname.toLowerCase().match(/^\/@([^/]+)\/video\//);
      if (!match || match[1] !== target) continue;

      const normalized = url.origin + url.pathname;
      if (!found.has(normalized)) {
        found.add(normalized);
        added++;
        automate.log("Found video: " + normalized);
      }
    } catch (_) {}
  }

  return added;
}

automate.log("TikTok Video Finder started.");
automate.log("Looking for @" + target);
automate.log("Stage: " + (state.stage || "feed"));

if (state.stage !== "profile") {
  if (!location.pathname.toLowerCase().startsWith("/foryou")) {
    automate.log("Opening For You feed…");
    return automate.navigate("https://www.tiktok.com/foryou", {
      stage: "feed",
      found: Array.from(found),
      feedScrolls: 0,
      profileScrolls: 0
    });
  }

  await automate.wait(5000);
  let targetSeenInFeed = !!state.targetSeenInFeed;
  let emptyScrolls = Number(state.emptyScrolls) || 0;
  const startScroll = Number(state.feedScrolls) || 0;

  for (let i = startScroll; i < maxFeedScrolls; i++) {
    const added = collectVideos();
    if (added > 0) targetSeenInFeed = true;

    if (targetSeenInFeed) {
      emptyScrolls = added === 0 ? emptyScrolls + 1 : 0;
      if (emptyScrolls >= emptyScrollLimit) {
        automate.log("Reached the empty-scroll limit in For You.");
        break;
      }
    }

    automate.scroll(0, 850);
    await automate.wait(scrollDelayMs);

    if ((i + 1) % 10 === 0) {
      automate.log(
        "For You scrolls: " + (i + 1) +
        "; unique videos: " + found.size +
        "; empty scrolls: " + emptyScrolls
      );
    }
  }

  if (!targetSeenInFeed) automate.log("No matching videos found in For You.");
  automate.log("For You scan finished. Opening @" + target + "…");

  return automate.navigate(profileUrl, {
    stage: "profile",
    found: Array.from(found),
    targetSeenInFeed,
    feedScrolls: maxFeedScrolls,
    profileScrolls: 0
  });
}

// The background runner re-injects this script after the profile page loads.
if (!location.pathname.toLowerCase().startsWith("/@" + target)) {
  automate.log("Opening target profile…");
  return automate.navigate(profileUrl, {
    ...state,
    stage: "profile",
    found: Array.from(found)
  });
}

await automate.wait(5000);
let profileEmptyScrolls = 0;
const profileStart = Number(state.profileScrolls) || 0;

for (let i = profileStart; i < maxProfileScrolls; i++) {
  const added = collectVideos();
  profileEmptyScrolls = added === 0 ? profileEmptyScrolls + 1 : 0;

  if (profileEmptyScrolls >= emptyScrollLimit) {
    automate.log("No new profile video links found. Stopping profile scan.");
    break;
  }

  automate.scroll(0, 900);
  await automate.wait(scrollDelayMs);

  if ((i + 1) % 10 === 0) {
    automate.log(
      "Profile scrolls: " + (i + 1) +
      "; unique videos: " + found.size
    );
  }
}

automate.log("--------------------------------");
automate.log("SEARCH FINISHED");
automate.log("User: @" + target);
automate.log("Unique video links: " + found.size);
automate.log("--------------------------------");

for (const url of found) automate.log(url);

return { username: target, uniqueVideos: found.size, urls: Array.from(found) };
