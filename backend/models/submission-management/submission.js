"use strict";
const { Model } = require("sequelize");
/** One applicant's response: the answers to the published version of a form. */
module.exports = (sequelize, DataTypes) => {
  class Submission extends Model {
    static associate(models) {
      Submission.belongsTo(models.Form, { foreignKey: "form_id", as: "form" });
      Submission.belongsTo(models.FormVersion, { foreignKey: "version_id", as: "version" });
      Submission.hasMany(models.SubmissionFile, { foreignKey: "submission_id", as: "files" });
    }
  }
  Submission.init(
    {
      submission_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      form_id: { type: DataTypes.UUID, allowNull: false },
      version_id: { type: DataTypes.UUID, allowNull: false },
      // Shown to the applicant, e.g. MF-000123
      reference_no: { type: DataTypes.STRING(30), allowNull: false, unique: true },
      answers: { type: DataTypes.JSONB, allowNull: false },
      // The normalized answer of the form's unique question (unique per form)
      unique_value: { type: DataTypes.STRING(200), allowNull: true },
      // Lower-case text of all answers, for searching
      search_text: { type: DataTypes.TEXT, allowNull: true },
      // The browser's one-time key, so a double tap does not save twice
      client_key: { type: DataTypes.STRING(64), allowNull: true },
      ip: { type: DataTypes.STRING(64), allowNull: true },
      user_agent: { type: DataTypes.STRING(400), allowNull: true },
      language: { type: DataTypes.STRING(2), allowNull: true },
      submitted_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    },
    {
      sequelize,
      modelName: "Submission",
      tableName: "submissions",
      timestamps: false,
      indexes: [
        { unique: true, fields: ["form_id", "unique_value"], name: "submissions_form_unique_value" },
        { unique: true, fields: ["form_id", "client_key"], name: "submissions_form_client_key" },
        { fields: ["form_id", "submitted_at"] },
      ],
    },
  );
  return Submission;
};
