export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Green Habit – National Sustainability Ecosystem API',
    version: '1.0.0',
    description: 'One Nation. One Green Ecosystem. Measurable Environmental Impact.',
  },
  servers: [{ url: '/api/v1' }],
  paths: {
    '/health': { get: { summary: 'Health & DB readiness check', responses: { '200': { description: 'OK' } } } },
    '/auth/register': { post: { summary: 'Register citizen account', responses: { '201': { description: 'Created' } } } },
    '/auth/login': { post: { summary: 'Authenticate and issue JWT + Refresh Token', responses: { '200': { description: 'OK' } } } },
    '/habits': { post: { summary: 'Submit habit for AI/Human verification & versioned impact calculation', responses: { '201': { description: 'Created' } } } },
    '/rewards/{id}/redeem': { post: { summary: 'Atomic server-priced EcoCoins reward redemption', responses: { '201': { description: 'Redeemed' } } } },
    '/civic/map': { get: { summary: 'PostGIS spatial query for nearby civic issues', responses: { '200': { description: 'OK' } } } },
    '/environment/overview': { get: { summary: 'Live AQI and Weather with source attribution', responses: { '200': { description: 'OK' } } } },
    '/iot/ingest': { post: { summary: 'HMAC-signed IoT sensor ingestion with replay protection', responses: { '202': { description: 'Accepted' } } } },
    '/esg/reports/csv': { get: { summary: 'Tenant-scoped ESG CSV export', responses: { '200': { description: 'CSV stream' } } } },
  },
};
