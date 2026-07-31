import express from "express";

const app = express();

app.use(express.json());

app.get("/api/health", (_request, response) => {
  response.status(200).json({
    status: "success",
    message: "API funcionando correctamente",
  });
});

export { app };
