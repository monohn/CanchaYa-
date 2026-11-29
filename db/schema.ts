// Intentionally empty by default.
// Add Drizzle tables here when the site actually needs a database.
// See examples/d1/db/schema.ts for an opt-in example.
import { sqliteTable, text, integer, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
export const users = sqliteTable('users', {
  id: text('id').primaryKey(), name: text('name').notNull(), email: text('email').notNull().unique(),
  password: text('password').notNull(), role: text('role').notNull(),
});
export const sessions = sqliteTable('sessions', {
  token: text('token').primaryKey(), userId: text('user_id').notNull().references(() => users.id), expires: integer('expires').notNull(),
});
export const courts = sqliteTable('courts', {
  id: text('id').primaryKey(), ownerId: text('owner_id').notNull().references(() => users.id),
  name: text('name').notNull(), district: text('district').notNull(), address: text('address').notNull(), description: text('description').notNull(),
  price: integer('price').notNull(), opening: integer('opening').notNull(), closing: integer('closing').notNull(),
  capacity: integer('capacity').notNull(), amenities: text('amenities').notNull(), responseMinutes: integer('response_minutes').notNull().default(15),
  active: integer('active').notNull().default(1), demo: integer('demo').notNull().default(0),
});
export const bookings = sqliteTable('bookings', {
  id: text('id').primaryKey(), courtId: text('court_id').notNull().references(() => courts.id), userId: text('user_id').notNull().references(() => users.id),
  date: text('date').notNull(), hour: integer('hour').notNull(), amount: integer('amount').notNull(), status: text('status').notNull(),
  payment: text('payment').notNull(), reason: text('reason').notNull().default(''), created: integer('created').notNull(), deadline: integer('deadline').notNull(),
}, t => [uniqueIndex('one_active_booking').on(t.courtId,t.date,t.hour).where(sql`${t.status} in ('pending','confirmed')`)]);
