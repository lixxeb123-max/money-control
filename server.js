const path = require('path');
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'shadussy',
  database: process.env.DB_NAME || 'money_control',
  waitForConnections: true,
  connectionLimit: 10
});

const TIPOS_VALIDOS = ['ingreso', 'gasto', 'ahorro'];

function validarMovimiento(body) {
  const errores = [];
  const tipo = typeof body.tipo === 'string' ? body.tipo.trim().toLowerCase() : '';
  const categoria = typeof body.categoria === 'string' ? body.categoria.trim() : '';
  const descripcion = typeof body.descripcion === 'string' ? body.descripcion.trim() : '';
  const monto = Number(body.monto);
  const fecha = typeof body.fecha === 'string' ? body.fecha.trim() : '';

  if (!TIPOS_VALIDOS.includes(tipo)) {
    errores.push('El tipo debe ser ingreso, gasto o ahorro.');
  }
  if (!categoria || categoria.length > 60) {
    errores.push('La categoría es obligatoria (máximo 60 caracteres).');
  }
  if (!descripcion || descripcion.length > 150) {
    errores.push('La descripción es obligatoria (máximo 150 caracteres).');
  }
  if (!Number.isFinite(monto) || monto <= 0) {
    errores.push('El monto debe ser un número mayor que 0.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(`${fecha}T00:00:00`))) {
    errores.push('La fecha debe tener un formato válido (AAAA-MM-DD).');
  }

  return {
    errores,
    datos: {
      tipo,
      categoria,
      descripcion,
      monto: Number(monto.toFixed(2)),
      fecha
    }
  };
}

// Consultar movimientos y resumen
app.get('/api/movimientos', async (req, res) => {
  try {
    const tipoFiltro = typeof req.query.tipo === 'string' ? req.query.tipo.trim().toLowerCase() : '';

    let sql = `
      SELECT id, tipo, categoria, descripcion, monto, DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha
      FROM movimientos
    `;
    const params = [];

    if (TIPOS_VALIDOS.includes(tipoFiltro)) {
      sql += ' WHERE tipo = ?';
      params.push(tipoFiltro);
    }

    sql += ' ORDER BY fecha DESC, id DESC';

    const [filas] = await pool.execute(sql, params);

    const [totalesRows] = await pool.execute(`
      SELECT
        COALESCE(SUM(CASE WHEN tipo = 'ingreso' THEN monto ELSE 0 END), 0) AS totalIngresos,
        COALESCE(SUM(CASE WHEN tipo = 'gasto' THEN monto ELSE 0 END), 0) AS totalGastos,
        COALESCE(SUM(CASE WHEN tipo = 'ahorro' THEN monto ELSE 0 END), 0) AS totalAhorros
      FROM movimientos
    `);

    const totales = totalesRows[0];
    const ingresos = Number(totales.totalIngresos);
    const gastos = Number(totales.totalGastos);
    const ahorros = Number(totales.totalAhorros);
    const disponible = Number((ingresos - gastos - ahorros).toFixed(2));

    res.json({
      movimientos: filas.map((m) => ({ ...m, monto: Number(m.monto) })),
      resumen: {
        ingresos,
        gastos,
        ahorros,
        disponible
      }
    });
  } catch (error) {
    console.error('Error al consultar movimientos:', error);
    res.status(500).json({ mensaje: 'Error interno al consultar los registros en la base de datos.' });
  }
});

// Registrar un nuevo movimiento
app.post('/api/movimientos', async (req, res) => {
  const { errores, datos } = validarMovimiento(req.body || {});

  if (errores.length > 0) {
    return res.status(400).json({ mensaje: errores.join(' ') });
  }

  try {
    const [resultado] = await pool.execute(
      `INSERT INTO movimientos (tipo, categoria, descripcion, monto, fecha)
       VALUES (?, ?, ?, ?, ?)`,
      [datos.tipo, datos.categoria, datos.descripcion, datos.monto, datos.fecha]
    );

    res.status(201).json({
      mensaje: 'Movimiento registrado correctamente.',
      movimiento: {
        id: resultado.insertId,
        ...datos
      }
    });
  } catch (error) {
    console.error('Error al registrar movimiento:', error);
    res.status(500).json({ mensaje: 'Error interno al guardar el movimiento en MySQL.' });
  }
});

// Eliminar un movimiento por ID
app.delete('/api/movimientos/:id', async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ mensaje: 'El ID del movimiento no es válido.' });
  }

  try {
    const [resultado] = await pool.execute(
      'DELETE FROM movimientos WHERE id = ?',
      [id]
    );

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ mensaje: 'No se encontró el movimiento indicado.' });
    }

    res.json({ mensaje: 'Movimiento eliminado correctamente.' });
  } catch (error) {
    console.error('Error al eliminar movimiento:', error);
    res.status(500).json({ mensaje: 'Error interno al eliminar el movimiento en MySQL.' });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor Money Control activo en http://localhost:${PORT}`);
});