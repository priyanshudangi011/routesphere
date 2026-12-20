export default {
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: (process.env.ROUTESPHERE_INTERNAL_API ?? 'http://127.0.0.1:4310') + '/api/v1/:path*' }];
  },
};
