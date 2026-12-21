/**
 * «Карта API»: what the site's pages really call, gathered from the traffic while «Проверка» watches — each
 * endpoint (method + path with its ids as :id) with how often, its answers, its time, the pages that call it, the
 * fields it was sent and answered (their types, how often there, null seen, an example), one request and one
 * answer to look at. A Swagger, when the site has one, only adds to it: what is not in it, what was never called.
 * Its parts live in `shared/apiMap/`; this module keeps the one import path.
 */
export * from './apiMap/model'
export * from './apiMap/endpoint'
export * from './apiMap/secrets'
export * from './apiMap/shape'
export * from './apiMap/calls'
export * from './apiMap/swaggerMatch'
export * from './apiMap/search'
export * from './apiMap/markdown'
