import type { Rest } from '../index';
import { query_bool, query_int, query_str } from '../utils';

export function register_client_routes(rest: Rest) {
  rest.router.get('/api/clients', { access: 'admin' }, (c) => {
    const detail = query_bool(c.req.query, 'detail');
    return {
      clients: Array.from(c.ctx.client_mgr.all).map(v => detail ? v.full_info : v.info ?? {}),
    };
  });

  rest.router.get('/api/clients/history', { access: 'admin' }, (c) =>
    c.ctx.history.list({
      limit: query_int(c.req.query, 'limit', 100, 1, 1000),
      q: query_str(c.req.query, 'q'),
      online_only: query_bool(c.req.query, 'online'),
    })
  );
}
