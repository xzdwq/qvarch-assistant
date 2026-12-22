/** How an agent writes a request block. */
export const HTTP_GUIDE = [
  'Формат .http (JetBrains / REST Client):',
  '```http name=login',
  'POST {{ config.base }}/api/auth/login',
  'Content-Type: application/json',
  '',
  '{"email": "{{ config.user }}", "password": "{{ secret }}"}',
  '```',
  'Результат: login = { status, ok, statusText, headers (нижний регистр), body (JSON распарсен), time (мс), size, url }.',
].join('\n')
