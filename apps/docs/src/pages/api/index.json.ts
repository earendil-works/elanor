import type {APIRoute} from 'astro';

import {json} from '../../lib/api.ts';

export const GET: APIRoute = () =>
  json({
    description:
      'Elanor design API. Fetch a token, icon, or logo index, then follow its links to individual files.',
    documentation: '/llms.txt',
    indexes: {
      tokens: '/api/tokens/index.json',
      icons: '/api/icons/index.json',
      logos: '/api/logos/index.json',
    },
    brandGuidelines: '/brand/llms.txt',
  });
