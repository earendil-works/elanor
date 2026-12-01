import type {APIRoute} from 'astro';

import {text} from '../lib/api.ts';
import {applicationSetup} from '../lib/application-setup.ts';
import {markdownLinks, withoutLintComments} from '../lib/component-docs.ts';

export const GET: APIRoute = async () =>
  text(markdownLinks(withoutLintComments((await applicationSetup()).body ?? '')), 'text/markdown');
