import { v4 as uuidv4 } from "uuid";
import ActivityLog from "./activityLog.model.js";
import { parsePaginationAndSort } from "../../utils/pagination.js";

const activityLogService = {
  async record({
    entity_type,
    entity_id,
    action,
    actor = null,
    changes = null,
    ip_address = null,
    transaction = undefined,
  }) {
    if (!entity_type || !entity_id || !action) return null;
    try {
      return await ActivityLog.create(
        {
          id: uuidv4(),
          entity_type,
          entity_id,
          action,
          actor_id: actor?.id || null,
          actor_name: actor?.username || actor?.name || actor?.email || "System",
          changes_json: changes,
          ip_address: ip_address ? String(ip_address).slice(0, 64) : null,
        },
        transaction ? { transaction } : undefined
      );
    } catch {
      // Never break primary transaction if activity table doesn't exist yet in partial mocks
      return null;
    }
  },

  async list(options = {}) {
    const { entity_type, entity_id, actor_id, action } = options;
    const { page, limit, offset } = parsePaginationAndSort(options, {
      allowedSortFields: ["createdAt"],
      defaultSortBy: "createdAt",
      defaultSortOrder: "DESC",
      defaultLimit: 25,
      maxLimit: 100,
    });

    const where = {};
    if (entity_type) where.entity_type = entity_type;
    if (entity_id) where.entity_id = entity_id;
    if (actor_id) where.actor_id = actor_id;
    if (action) where.action = action;

    const { count, rows } = await ActivityLog.findAndCountAll({
      where,
      limit,
      offset,
      order: [["createdAt", "DESC"]],
    });

    return {
      total: count,
      currentPage: page,
      totalPages: Math.ceil(count / limit),
      data: rows.map((r) => {
        const plain = typeof r.get === "function" ? r.get({ plain: true }) : r;
        let changes = plain.changes_json;
        if (typeof changes === "string") {
          try {
            changes = JSON.parse(changes);
          } catch {
            changes = null;
          }
        }
        return { ...plain, changes_json: changes };
      }),
    };
  },
};

export default activityLogService;
