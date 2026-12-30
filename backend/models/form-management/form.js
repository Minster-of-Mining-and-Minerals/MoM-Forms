"use strict";
const { Model } = require("sequelize");
/**
 * A form. Its questions live in FormVersion.definition (draft → published → retired).
 * People can submit while: a version is published, the form is accepting, and now is between
 * opens_at and closes_at (when set).
 */
module.exports = (sequelize, DataTypes) => {
  class Form extends Model {
    static associate(models) {
      Form.hasMany(models.FormVersion, { foreignKey: "form_id", as: "versions" });
      Form.hasMany(models.Submission, { foreignKey: "form_id", as: "submissions" });
    }
  }
  Form.init(
    {
      form_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      // The public address: /f/<slug>, a 5-character ID (utils/shortId.js)
      slug: { type: DataTypes.STRING(80), allowNull: false, unique: true },
      // The address from before short IDs; /register/<legacy_slug> still leads to the form
      legacy_slug: { type: DataTypes.STRING(80), allowNull: true, unique: true },
      code: { type: DataTypes.STRING(40), allowNull: true },
      name: { type: DataTypes.STRING(200), allowNull: false },
      name_am: { type: DataTypes.STRING(300), allowNull: true },
      description: { type: DataTypes.TEXT, allowNull: true },
      description_am: { type: DataTypes.TEXT, allowNull: true },
      is_active: { type: DataTypes.BOOLEAN, defaultValue: true },
      // Closed by hand (overrides the dates)
      accepting: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      opens_at: { type: DataTypes.DATE, allowNull: true },
      closes_at: { type: DataTypes.DATE, allowNull: true },
      // The public page counts down to opens_at or closes_at
      show_countdown: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      // Days after closes_at that the link says "This form is closed" before "not found"; 0 = at once
      closed_page_days: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      // The question whose answer may be used only once (e.g. "phone"); null = no duplicate check
      unique_field_key: { type: DataTypes.STRING(60), allowNull: true },
      success_message: { type: DataTypes.TEXT, allowNull: true },
      success_message_am: { type: DataTypes.TEXT, allowNull: true },
      created_by: { type: DataTypes.UUID, allowNull: true },
    },
    { sequelize, modelName: "Form", tableName: "forms", timestamps: true, createdAt: "created_at", updatedAt: "updated_at" },
  );
  return Form;
};
