/**
 * Show the advocate directory at /advocates/ on the interview's own address, so that the
 * two look like one site. Requests are passed on to the directory's server, which stays a
 * separate process with its own database. It is given no conversation. The administrator's
 * pages are not passed on; they stay on the directory's own port.
 */
import http from "node:http";

export function mountAdvocates(app, port) {
  app.use("/advocates", (req, res) => {
    if (/^\/(api\/)?admin(\/|$)/i.test(req.path)) return res.sendStatus(404);
    // The directory accepts only its own address. The caller's was checked before this.
    const headers = { ...req.headers, host: `127.0.0.1:${port}` };
    delete headers.origin;
    const passed = http.request(
      {
        host: "127.0.0.1",
        port,
        method: req.method,
        path: req.originalUrl,
        headers,
      },
      (answer) => {
        res.writeHead(answer.statusCode, answer.headers);
        answer.on("error", () => res.destroy());
        answer.pipe(res);
      },
    );
    passed.on("error", () => {
      if (res.headersSent) return res.destroy();
      res.status(502).json({
        error:
          "The advocates part of AdvDesk is not running. Start it with npm run dev.",
      });
    });
    res.on("close", () => passed.destroy());
    req.pipe(passed);
  });
}
