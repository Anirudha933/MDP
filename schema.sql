-- ============================================================================
-- OrderFlow Cloud - Database Initialization SQL Script
-- ============================================================================
-- Run these commands as a superuser (e.g., postgres) to initialize the databases.
-- TypeORM is configured with synchronize: true for development, so once the
-- databases are created, starting the services will automatically create the tables.
-- ============================================================================

-- 1. Create Databases
CREATE DATABASE orderflow_auth;
CREATE DATABASE orderflow_catalog;
CREATE DATABASE orderflow_inventory;
CREATE DATABASE orderflow_order;
CREATE DATABASE orderflow_payment;
CREATE DATABASE orderflow_notification;

-- 2. Schema Structure Reference (For production or manual creation)

---------------------------------------------------------
-- AUTH SERVICE (`orderflow_auth` database)
---------------------------------------------------------
/*
\c orderflow_auth;

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  name VARCHAR(255) NOT NULL,
  role VARCHAR(50) DEFAULT 'CUSTOMER',
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);
*/

---------------------------------------------------------
-- CATALOG SERVICE (`orderflow_catalog` database)
---------------------------------------------------------
/*
\c orderflow_catalog;

CREATE TABLE items (
  id VARCHAR(255) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  price DECIMAL(10, 2) NOT NULL,
  currency VARCHAR(10) DEFAULT 'USD',
  sku VARCHAR(255) UNIQUE NOT NULL,
  category VARCHAR(255) NOT NULL,
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);
*/

---------------------------------------------------------
-- INVENTORY SERVICE (`orderflow_inventory` database)
---------------------------------------------------------
/*
\c orderflow_inventory;

CREATE TABLE inventory (
  "itemId" VARCHAR(255) PRIMARY KEY,
  sku VARCHAR(255) NOT NULL,
  available INT DEFAULT 0,
  reserved INT DEFAULT 0,
  total INT DEFAULT 0,
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);
*/

---------------------------------------------------------
-- ORDER SERVICE (`orderflow_order` database)
---------------------------------------------------------
/*
\c orderflow_order;

CREATE TABLE orders (
  "orderId" VARCHAR(255) PRIMARY KEY,
  "userId" VARCHAR(255) NOT NULL,
  status VARCHAR(50) DEFAULT 'pending',
  "shippingAddress" JSONB,
  "totalAmount" DECIMAL(10, 2) NOT NULL,
  currency VARCHAR(10) DEFAULT 'USD',
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE order_items (
  id VARCHAR(255) PRIMARY KEY,
  "itemId" VARCHAR(255) NOT NULL,
  quantity INT NOT NULL,
  "priceAtPurchase" DECIMAL(10, 2) NOT NULL,
  "orderOrderId" VARCHAR(255) REFERENCES orders("orderId") ON DELETE CASCADE
);
*/

---------------------------------------------------------
-- PAYMENT SERVICE (`orderflow_payment` database)
---------------------------------------------------------
/*
\c orderflow_payment;

CREATE TABLE payments (
  "paymentId" VARCHAR(255) PRIMARY KEY,
  "orderId" VARCHAR(255) NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  currency VARCHAR(10) DEFAULT 'USD',
  status VARCHAR(50) NOT NULL,
  "transactionId" VARCHAR(255) NOT NULL,
  provider VARCHAR(50) DEFAULT 'stripe',
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);
*/

---------------------------------------------------------
-- NOTIFICATION SERVICE (`orderflow_notification` database)
---------------------------------------------------------
/*
\c orderflow_notification;

CREATE TABLE notifications (
  id VARCHAR(255) PRIMARY KEY,
  recipient VARCHAR(255) NOT NULL,
  channel VARCHAR(50) NOT NULL,
  subject VARCHAR(255),
  body TEXT NOT NULL,
  status VARCHAR(50) DEFAULT 'pending',
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);
*/
