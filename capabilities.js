/* Capability boundary for a future real licensing provider. No payment gate. */
(() => {
 'use strict';
 const names=['clicker','keyPresser','sequences','autoScroll','autoRefresh','smartDetection','actionRecorder','smartWatchdog','selfHealing','visualDebugger','screenshotCheckpoints','workflowTemplates','runHistory'];
 const core=new Set(['clicker','keyPresser','sequences','autoScroll','autoRefresh','smartDetection','actionRecorder']);
 let resolver=null;
 function available(name){return names.includes(name)&&(core.has(name)||!resolver||resolver(name)===true);}
 function list(){return Object.fromEntries(names.map(name=>[name,available(name)]));}
 function setResolver(provider){if(provider!==null&&typeof provider!=='function')throw new Error('The capability resolver must be a function.');resolver=provider;}
 globalThis.AutoTabCapabilities={available,list,setResolver};
})();
