CREATE DATABASE IF NOT EXISTS money_control
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE money_control;

CREATE TABLE IF NOT EXISTS movimientos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tipo ENUM('ingreso', 'gasto', 'ahorro') NOT NULL,
  categoria VARCHAR(60) NOT NULL,
  descripcion VARCHAR(150) NOT NULL,
  monto DECIMAL(10, 2) NOT NULL,
  fecha DATE NOT NULL,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);