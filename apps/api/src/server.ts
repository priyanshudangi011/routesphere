import { app, port } from './app.js';
app.listen(port,process.env.ROUTESPHERE_API_HOST??'127.0.0.1',()=>console.log('RouteSphere API listening on ' + port));
