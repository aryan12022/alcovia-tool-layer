import 'dotenv/config';
import {createApp} from './server';

const port = Number(process.env.PORT ?? 8000);
const {app} = createApp();

app.listen(port, () => {
  console.log(`Alcovia tool service listening on http://localhost:${port}`);
});
