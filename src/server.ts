import express, {NextFunction, Request, Response} from 'express';
import {ToolError} from './errors';
import {executeTool, getToolsMetadata} from './registry';
import {DataStore, StoreOptions} from './store';

export function createApp(storeOptions?: StoreOptions) {
  const store = new DataStore(storeOptions);
  const app = express();

  app.use(express.json());

  app.get('/tools', (_req: Request, res: Response) => {
    res.json({tools: getToolsMetadata()});
  });

  app.post('/reset', (_req: Request, res: Response) => {
    store.reset();
    res.json({ok: true});
  });

  app.post('/tools/:tool_name', (req: Request, res: Response) => {
    try {
      const toolName = String(req.params.tool_name);
      const data = executeTool(toolName, req.body, store);
      res.json({ok: true, data});
    } catch (err) {
      if (err instanceof ToolError) {
        const status =
          err.code === 'forbidden'
            ? 403
            : err.code === 'not_found'
              ? 404
              : 400;
        res.status(status).json({
          ok: false,
          error: {
            code: err.code,
            message: err.message,
          },
        });
        return;
      }
      res.status(500).json({
        ok: false,
        error: {
          code: 'invalid_request',
          message: 'Internal server error.',
        },
      });
    }
  });

  // Handle malformed JSON request bodies
  app.use(
    (err: unknown, _req: Request, res: Response, next: NextFunction) => {
      if (err instanceof SyntaxError) {
        res.status(400).json({
          ok: false,
          error: {
            code: 'invalid_request',
            message: 'Malformed JSON request body.',
          },
        });
        return;
      }
      next(err);
    },
  );

  return {app, store};
}
