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
  host: process.env.DB_HOST || process.env.MYSQLHOST || 'localhost',
  port: Number(process.env.DB_PORT || process.env.MYSQLPORT) || 3306,
  user: process.env.DB_USER || process.env.MYSQLUSER || 'root',
  password: process.env.DB_PASSWORD || process.env.MYSQLPASSWORD || 'shadussy',
  database: process.env.DB_NAME || process.env.MYSQLDATABASE || 'money_control',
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

// Consultar movimientos, resumen y meta de ahorro semanal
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

    const [ahorroSemanaRows] = await pool.execute(`
      SELECT
        COALESCE(SUM(monto), 0) AS ahorroSemana
      FROM movimientos
      WHERE tipo = 'ahorro'
        AND YEARWEEK(fecha, 1) = YEARWEEK(CURDATE(), 1)
    `);

    const [metaRows] = await pool.execute(`
      SELECT monto_meta
      FROM meta_ahorro_semanal
      WHERE id = 1
    `);

    const totales = totalesRows[0];
    const ingresos = Number(totales.totalIngresos);
    const gastos = Number(totales.totalGastos);
    const ahorros = Number(totales.totalAhorros);
    const disponible = Number((ingresos - gastos - ahorros).toFixed(2));
    const ahorroSemana = Number(ahorroSemanaRows[0]?.ahorroSemana || 0);
    const metaSemanal = Number(metaRows[0]?.monto_meta || 0);

    res.json({
      movimientos: filas.map((m) => ({ ...m, monto: Number(m.monto) })),
      resumen: {
        ingresos,
        gastos,
        ahorros,
        disponible
      },
      metaAhorro: {
        metaSemanal,
        ahorroSemana,
        restante: Number(Math.max(metaSemanal - ahorroSemana, 0).toFixed(2)),
        porcentaje: metaSemanal > 0 ? Math.min(Number(((ahorroSemana / metaSemanal) * 100).toFixed(1)), 100) : 0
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

// Editar un movimiento existente
app.put('/api/movimientos/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ mensaje: 'El ID del movimiento no es válido.' });
  }

  const { errores, datos } = validarMovimiento(req.body || {});
  if (errores.length > 0) {
    return res.status(400).json({ mensaje: errores.join(' ') });
  }

  try {
    const [resultado] = await pool.execute(
      `UPDATE movimientos
       SET tipo = ?, categoria = ?, descripcion = ?, monto = ?, fecha = ?
       WHERE id = ?`,
      [datos.tipo, datos.categoria, datos.descripcion, datos.monto, datos.fecha, id]
    );

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ mensaje: 'No se encontró el movimiento indicado.' });
    }

    res.json({
      mensaje: 'Movimiento actualizado correctamente.',
      movimiento: { id, ...datos }
    });
  } catch (error) {
    console.error('Error al actualizar movimiento:', error);
    res.status(500).json({ mensaje: 'Error interno al actualizar el movimiento en MySQL.' });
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

// Actualizar la meta de ahorro semanal
app.put('/api/meta-ahorro', async (req, res) => {
  const meta = Number(req.body?.montoMeta);

  if (!Number.isFinite(meta) || meta < 0) {
    return res.status(400).json({ mensaje: 'La meta semanal debe ser un número igual o mayor que 0.' });
  }

  const montoRedondeado = Number(meta.toFixed(2));

  try {
    await pool.execute(
      `INSERT INTO meta_ahorro_semanal (id, monto_meta)
       VALUES (1, ?)
       ON DUPLICATE KEY UPDATE monto_meta = VALUES(monto_meta)`,
      [montoRedondeado]
    );

    res.json({
      mensaje: 'Meta de ahorro semanal actualizada.',
      metaSemanal: montoRedondeado
    });
  } catch (error) {
    console.error('Error al actualizar meta de ahorro:', error);
    res.status(500).json({ mensaje: 'Error interno al guardar la meta de ahorro.' });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor Money Control activo en http://localhost:${PORT}`);
});