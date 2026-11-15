import express from "express";
import {
  previsualizarInventarioEquipos,
} from "../controllers/inventarioEquipoController.js";

const router = express.Router();

router.get("/preview", previsualizarInventarioEquipos);

export default router;
