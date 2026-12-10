// Scrollbars that take room, as a Mac set to always show them draws: the browsers here draw overlay
// scrollbars, which take none. In the first layer, so that every style on the page, such as one
// that hides a scrollbar, overrides them.
const classic = document.createElement('style');
classic.textContent =
  '@layer classic-scrollbars { ::-webkit-scrollbar { inline-size: 12px; block-size: 12px; background: #ccc; } ::-webkit-scrollbar-thumb { background: #888; } }';
document.head.prepend(classic);
