self.addEventListener('fetch', (event) => {
  const request = event.request,
    url = new URL(request.url);
  if (
    request.method === 'GET' &&
    url.origin === location.origin &&
    /^\/notes\/(children|community|ethics|mental|maternity)\.pdf$/.test(
      url.pathname,
    )
  ) {
    event.respondWith(
      caches
        .open('nursing-pdfs-v3')
        .then(
          async (cache) => (await cache.match(url.pathname)) || fetch(request),
        ),
    );
  }
});
