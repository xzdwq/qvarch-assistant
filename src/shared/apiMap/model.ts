/** The map's data: an endpoint with its calls, answers, time, pages, the fields it was sent and answered. */

export interface FieldStat {
  /** string / number / boolean / null / object / array. */
  types: string[]
  /** In how many bodies it was. */
  n: number
  /** How many times it was null. */
  nulls: number
  /** A value seen (secrets hidden, long text cut). */
  ex?: string
  /** A string's look: uuid, date-time, date, email, url, число-строкой. */
  fmt?: string
}
export interface Shape {
  /** The bodies looked at. */
  bodies: number
  /** path (a.b[].c; ids among the keys as :id) → what was seen. */
  fields: Record<string, FieldStat>
}
export interface ApiSample {
  at: number
  url: string
  status: number
  contentType?: string
  reqBody?: string
  resBody?: string
  /** The headers sent and answered, as they were (see `headerList`). */
  reqHeaders?: Array<[string, string]>
  resHeaders?: Array<[string, string]>
}
export interface ApiEndpoint {
  /** `${method} ${host}${path}` (and ` · ${op}`) — the same endpoint whatever the ids. */
  key: string
  method: string
  host: string
  path: string
  /** GraphQL / JSON-RPC: the operation (one address, many of them). */
  op?: string
  count: number
  first: number
  last: number
  /** Answer → times ('0' — the request did not get through). */
  statuses: Record<string, number>
  msSum: number
  msMax: number
  /** The query's keys seen. */
  query: string[]
  /** The pages (their path, ids as :id) that called it → times. */
  pages: Record<string, number>
  req: Shape
  res: Shape
  /** The last good call and the last failed one. */
  sample?: ApiSample
  errSample?: ApiSample
}
/** One request done, as the map takes it. */
export interface ApiCall {
  method: string
  url: string
  page: string
  status: number
  ms: number
  at: number
  contentType?: string
  reqBody?: string
  resBody?: string
  reqHeaders?: Record<string, string>
  resHeaders?: Record<string, string>
}
