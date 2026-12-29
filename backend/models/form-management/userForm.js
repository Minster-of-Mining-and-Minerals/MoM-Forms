"use strict";
const { Model } = require("sequelize");
/** A form a person may work with (services/formAccess.js). */
module.exports = (sequelize, DataTypes) => {
  class UserForm extends Model {
    static associate(models) {
      UserForm.belongsTo(models.User, { foreignKey: "user_id", as: "user" });
      UserForm.belongsTo(models.Form, { foreignKey: "form_id", as: "form" });
    }
  }
  UserForm.init(
    {
      user_form_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      user_id: { type: DataTypes.UUID, allowNull: false },
      form_id: { type: DataTypes.UUID, allowNull: false },
      assigned_by: { type: DataTypes.UUID, allowNull: true },
    },
    { sequelize, modelName: "UserForm", tableName: "user_forms", timestamps: true, createdAt: "created_at", updatedAt: "updated_at" },
  );
  return UserForm;
};
