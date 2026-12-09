import { promises as fs } from 'node:fs';
import path from 'node:path';

/**
 * Stockage de commandes simple et sérialisé (fichier JSON).
 * ⚠️ Pour la production, remplacer par une vraie base de données
 * (PostgreSQL, SQLite, Firestore...) avec une contrainte d'unicité sur `delivered`.
 */
export class OrderStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.cache = null;
    this.queue = Promise.resolve();
  }

  async load() {
    if (this.cache) return this.cache;
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      this.cache = {
        orders: parsed.orders || {},
        processedEvents: parsed.processedEvents || {},
      };
    } catch (error) {
      if (error.code === 'ENOENT') {
        this.cache = { orders: {}, processedEvents: {} };
      } else {
        throw error;
      }
    }
    return this.cache;
  }

  async persist() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(this.cache, null, 2), 'utf8');
    await fs.rename(tmp, this.filePath);
  }

  /** Exécute une opération en exclusivité, puis persiste. */
  exclusive(fn) {
    const run = this.queue.then(async () => {
      const data = await this.load();
      const result = await fn(data);
      await this.persist();
      return result;
    });
    this.queue = run.catch(() => {});
    return run;
  }

  async create(order) {
    return this.exclusive((data) => {
      data.orders[order.id] = order;
      return order;
    });
  }

  async get(id) {
    const data = await this.load();
    return data.orders[id] || null;
  }

  async update(id, patch) {
    return this.exclusive((data) => {
      const order = data.orders[id];
      if (!order) return null;
      Object.assign(order, patch);
      return order;
    });
  }

  async findByPaymentId(paymentId) {
    const data = await this.load();
    return Object.values(data.orders).find((order) => order.paymentId === paymentId) || null;
  }

  /**
   * Marque une commande comme livrée de façon idempotente.
   * @returns {{order: object|null, firstTime: boolean}}
   */
  async deliver(id, patch) {
    return this.exclusive((data) => {
      const order = data.orders[id];
      if (!order) return { order: null, firstTime: false };
      const firstTime = !order.delivered;
      Object.assign(order, patch, {
        delivered: true,
        deliveredAt: order.deliveredAt || new Date().toISOString(),
      });
      return { order, firstTime };
    });
  }

  /** Enregistre un event webhook ; renvoie false si déjà traité (déduplication). */
  async markEventProcessed(key) {
    return this.exclusive((data) => {
      if (data.processedEvents[key]) return false;
      data.processedEvents[key] = new Date().toISOString();
      return true;
    });
  }
}
