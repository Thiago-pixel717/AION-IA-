import Fastify, { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import routes from './routes';

export async function createServer() {
  const app = Fastify({ logger: true });
  await app.register(routes);
  app.setErrorHandler((err: FastifyError, _req: FastifyRequest, reply: FastifyReply) => {
    app.log.error({ err }, 'unhandled_error');
    reply.code(500).send({ error: 'Internal error' });
  });
  app.setNotFoundHandler((_req: FastifyRequest, reply: FastifyReply) => {
    reply.code(404).send({ error: 'Not found' });
  });
  return app;
}
