"use strict";
/**
 * From one volunteer registration to a general form system:
 *   - forms.slug becomes a 5-character ID (/f/k7m2x); the old address is kept in legacy_slug and redirected
 *   - the "when closed" texts are removed (a closed form shows "page not found")
 *   - the role registration_officer is renamed response_officer
 */
const { freeShortId } = require("../utils/shortId");

module.exports = {
  async up(queryInterface, Sequelize) {
    const q = queryInterface.sequelize;
    await q.transaction(async (transaction) => {
      await queryInterface.addColumn("forms", "legacy_slug", { type: Sequelize.STRING(80), allowNull: true, unique: true }, { transaction });
      const [forms] = await q.query("SELECT form_id, slug FROM forms", { transaction });
      const used = new Set(forms.map((f) => f.slug));
      for (const f of forms) {
        const slug = await freeShortId((id) => used.has(id));
        used.add(slug);
        await q.query("UPDATE forms SET legacy_slug = slug, slug = :slug WHERE form_id = :id", { replacements: { slug, id: f.form_id }, transaction });
      }
      await queryInterface.removeColumn("forms", "closed_message", { transaction });
      await queryInterface.removeColumn("forms", "closed_message_am", { transaction });
      await q.query(
        `UPDATE roles SET name = 'response_officer', description = 'Reads responses and exports them to Excel'
          WHERE name = 'registration_officer' AND NOT EXISTS (SELECT 1 FROM roles WHERE name = 'response_officer')`,
        { transaction },
      );
    });
  },
  async down(queryInterface, Sequelize) {
    const q = queryInterface.sequelize;
    await q.transaction(async (transaction) => {
      await q.query("UPDATE roles SET name = 'registration_officer' WHERE name = 'response_officer'", { transaction });
      await queryInterface.addColumn("forms", "closed_message", { type: Sequelize.TEXT }, { transaction });
      await queryInterface.addColumn("forms", "closed_message_am", { type: Sequelize.TEXT }, { transaction });
      await q.query("UPDATE forms SET slug = legacy_slug WHERE legacy_slug IS NOT NULL", { transaction });
      await queryInterface.removeColumn("forms", "legacy_slug", { transaction });
    });
  },
};
