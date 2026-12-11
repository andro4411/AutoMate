
'use strict';

const applyTheme = value => {
  document.documentElement.dataset.theme = value === 'dark' ? 'dark' : 'light';
};
chrome.storage.local.get('uiTheme')
  .then(value => applyTheme(value.uiTheme))
  .catch(() => applyTheme('light'));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.uiTheme) applyTheme(changes.uiTheme.newValue);
});
document.querySelector('#closeHelp').addEventListener('click', () => window.close());

const links = [...document.querySelectorAll('.sidebar-link')];
const sections = links.map(link => document.getElementById(link.hash.slice(1))).filter(Boolean);

function updateCurrentTopic() {
  const marker = 112;
  // Observer callbacks contain only changed entries, which can incorrectly select
  // a topic that just left the viewport. Compare all section positions instead.
  let current = sections[0];
  for (const section of sections) {
    if (section.getBoundingClientRect().top <= marker) current = section;
    else break;
  }
  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
    current = sections.at(-1);
  }
  links.forEach(link => {
    const active = link.hash === '#' + current?.id;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}

let scheduled = false;
function scheduleTopicUpdate() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    updateCurrentTopic();
  });
}
window.addEventListener('scroll', scheduleTopicUpdate, {passive: true});
window.addEventListener('resize', scheduleTopicUpdate);
window.addEventListener('hashchange', scheduleTopicUpdate);
updateCurrentTopic();
