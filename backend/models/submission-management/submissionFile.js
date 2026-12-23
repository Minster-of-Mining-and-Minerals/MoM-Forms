"use strict";
const { Model } = require("sequelize");
/**
 * A file an applicant uploaded to a file question. Uploaded before submitting (submission_id null,
 * tied to the browser's upload_token), then attached on submit. Unattached files are deleted after a few hours.
 */
module.exports = (sequelize, DataTypes) => {
  class SubmissionFile extends Model {
    static associate(models) {
      SubmissionFile.belongsTo(models.Submission, { foreignKey: "submission_id", as: "submission" });
      SubmissionFile.belongsTo(models.Form, { foreignKey: "form_id", as: "form" });
    }
  }
  SubmissionFile.init(
    {
      file_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      form_id: { type: DataTypes.UUID, allowNull: false },
      submission_id: { type: DataTypes.UUID, allowNull: true },
      field_key: { type: DataTypes.STRING(60), allowNull: false },
      upload_token: { type: DataTypes.STRING(64), allowNull: false },
      storage_key: { type: DataTypes.STRING(300), allowNull: false },
      original_name: { type: DataTypes.STRING(255), allowNull: false },
      mime_type: { type: DataTypes.STRING(120), allowNull: false },
      kind: { type: DataTypes.STRING(20), allowNull: false },
      size_bytes: { type: DataTypes.BIGINT, allowNull: false },
      ip: { type: DataTypes.STRING(64), allowNull: true },
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    },
    { sequelize, modelName: "SubmissionFile", tableName: "submission_files", timestamps: false, indexes: [{ fields: ["submission_id"] }, { fields: ["upload_token"] }] },
  );
  return SubmissionFile;
};
