import {Button, ImageViewer, type ImageViewerItem} from '@earendil-works/elanor-react';

const source = `flowchart LR
  request[Request] --> check{Signed in?}
  check -->|Yes| answer[Answer]
  check -->|No| login[Sign-in page]`;

// Demo only: a drawing of `source` written by hand. Draw yours with Markdown's diagram engine,
// which checks a drawing before it's shown. Without a width, it fills the viewer's box.
const drawing = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 240" font-family="sans-serif" font-size="16" role="img" aria-label="A request goes to a sign-in check: signed in, it gets the answer, else the sign-in page.">
<rect width="640" height="240" fill="#ffffff"/>
<g fill="none" stroke="#4f6a78" stroke-width="2">
<path d="M150 120h60M330 120l60-60h30M330 120l60 60h30"/>
<rect x="30" y="95" width="120" height="50" rx="8"/>
<path d="M270 70l60 50-60 50-60-50z"/>
<rect x="420" y="35" width="160" height="50" rx="8"/>
<rect x="420" y="155" width="160" height="50" rx="8"/>
</g>
<g fill="#1f2a30" text-anchor="middle">
<text x="90" y="126">Request</text>
<text x="270" y="126">Signed in?</text>
<text x="500" y="66">Answer</text>
<text x="500" y="186">Sign-in page</text>
<text x="370" y="76" font-size="13">Yes</text>
<text x="370" y="176" font-size="13">No</text>
</g>
</svg>`;

const diagram: ImageViewerItem = {
  // The file Download saves and draws as a PNG, at its own size.
  src: `data:image/svg+xml,${encodeURIComponent(drawing.replace('<svg ', '<svg width="640" height="240" '))}`,
  filename: 'sign-in-flow.svg',
  alt: 'A request goes to a sign-in check: signed in, it gets the answer, else the sign-in page.',
  width: 640,
  height: 240,
  source: {text: source, filename: 'sign-in-flow.mmd'},
};

const viewer = ImageViewer.createHandle();

export default function ImageViewerDiagram() {
  return (
    <>
      <ImageViewer.Trigger
        handle={viewer}
        pictures={[diagram]}
        index={0}
        render={<Button hierarchy="secondary" />}
      >
        Open the diagram
      </ImageViewer.Trigger>
      <ImageViewer.Root handle={viewer}>
        <ImageViewer.Popup zoom={{}}>
          <ImageViewer.Picture
            // Demo only: `drawing` is this file's own. Insert only a drawing that's been checked.
            renderItem={() => <div dangerouslySetInnerHTML={{__html: drawing}} />}
          />
          <ImageViewer.Actions>
            <ImageViewer.CopySource />
            <ImageViewer.Download formats={['image', 'png', 'source']} />
          </ImageViewer.Actions>
          <ImageViewer.Close />
          <ImageViewer.Zoom>
            <ImageViewer.ZoomOut />
            <ImageViewer.ZoomLevel />
            <ImageViewer.ZoomIn />
            <ImageViewer.ZoomReset />
          </ImageViewer.Zoom>
        </ImageViewer.Popup>
      </ImageViewer.Root>
    </>
  );
}
