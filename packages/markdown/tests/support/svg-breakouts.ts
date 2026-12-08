// Drawings written to leave SVG for HTML in a page, where a `title`'s or a `desc`'s content and what
// follows the root are HTML. Each fails the check; as written, the first runs a script in Chromium
// and the third restyles the page (tests/browser/svg-check.test.ts). `run` names what a script in
// them sets on `window`.
export const run = 'svgBreakout';

// A picture of an empty `data:` address fails at once, without asking the network, so its handler
// runs as soon as the page takes it, also on a loaded machine.
const script = `<img src=data:, onerror=window.${run}=1>`;
const restyle = '<style>body{background-color:rgb(255, 0, 0)}</style>';

export const breakouts: readonly string[] = [
  // An attribute's `</title>` closes the HTML title the inner one is: the review's own payload.
  `<svg id="r"><title><title><a data-x="</title>${script}"></a></title></title></svg>`,
  `<svg id="r"><desc><desc><a data-x="</desc>${script}"></a></desc></desc></svg>`,
  `<svg id="r"><title><title><a data-x="</title>${restyle}"></a></title></title></svg>`,
  `<svg id="r"><title><desc><a data-x="</desc>${script}"></a></desc></title></svg>`,
  // HTML in a title or a description.
  `<svg id="r"><title>${restyle}</title></svg>`,
  `<svg id="r"><desc>${restyle}</desc></svg>`,
  `<svg id="r"><title>${script}</title></svg>`,
  `<svg id="r"><title><!--</title>${script}--></title></svg>`,
  `<svg id="r"><title><![CDATA[</title>${script}]]></title></svg>`,
  // What follows the root is the page's.
  `<svg id="r"></svg>${restyle}`,
  `<svg id="r"></svg>${script}`,
  `<svg id="r"/>${script}`,
  // End tags that don't close the innermost element.
  `<svg id="r"><g><title>x</g>${script}</title></svg>`,
  `<svg id="r"><g></svg>${script}</g>`,
];

/** Drawings whose markup only looks like a breakout: an attribute's text, which stays text. */
export const inertLookalikes: readonly string[] = [
  `<svg id="r"><a data-x="</style>${restyle}"><text>x</text></a></svg>`,
  `<svg id="r"><g data-x="</title>${script}"/><title>a &lt;b&gt;</title></svg>`,
  `<svg id="r"><style>#r a{fill:red}</style><a data-x="</svg>${script}"><text>x</text></a></svg>`,
  // Quotes and ampersands as references, which stay in the value.
  `<svg id="r"><g data-x="&quot; onload=&quot;window.${run}=1"/></svg>`,
  `<svg id="r"><g data-x="&amp;quot; onload=&amp;quot;window.${run}=1"/></svg>`,
];
