// Rendering for the react subpath's tests: React's HTML without class names, which the build hashes.
import type {ReactElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

export const html = (element: ReactElement): string =>
  renderToStaticMarkup(element).replaceAll(/ class="[^"]*"/g, '');
