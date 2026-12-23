"use strict";
/**
 * The whole database of the volunteer registration system, for a new, empty database.
 * Account tables follow the inspection system's user management (same columns), so the copied
 * code works unchanged. Every account belongs to the one root organisation row (seeded).
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("sector_nodes", {
      sector_node_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal("gen_random_uuid()") },
      parent_id: { type: Sequelize.UUID, references: { model: "sector_nodes", key: "sector_node_id" }, onDelete: "SET NULL", onUpdate: "CASCADE" },
      name: { type: Sequelize.STRING(255), allowNull: false },
      name_am: { type: Sequelize.STRING(255) },
      description_am: { type: Sequelize.TEXT },
      head_id: { type: Sequelize.UUID },
      description: { type: Sequelize.TEXT },
      level: { type: Sequelize.INTEGER, defaultValue: 1 },
      is_active: { type: Sequelize.BOOLEAN, defaultValue: true },
      logo_key: { type: Sequelize.STRING(255) },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("now") },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("now") },
      deleted_at: { type: Sequelize.DATE },
    });
    await queryInterface.addIndex("sector_nodes", ["parent_id"], { name: "sector_nodes_parent_id" });
    await queryInterface.createTable("user_types", {
      user_type_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal("gen_random_uuid()") },
      name: { type: Sequelize.STRING(100), allowNull: false, unique: true },
      description: { type: Sequelize.TEXT },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("now") },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("now") },
    });
    await queryInterface.createTable("attachments", {
      attachment_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal("gen_random_uuid()") },
      file_name: { type: Sequelize.STRING(255), allowNull: false },
      file_path: { type: Sequelize.STRING(500), allowNull: false },
      uploaded_by: { type: Sequelize.UUID },
      created_at: { type: Sequelize.DATE, defaultValue: Sequelize.fn("now") },
    });
    await queryInterface.createTable("users", {
      user_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal("gen_random_uuid()") },
      sector_node_id: { type: Sequelize.UUID, allowNull: false, references: { model: "sector_nodes", key: "sector_node_id" }, onDelete: "RESTRICT", onUpdate: "CASCADE" },
      department_id: { type: Sequelize.UUID, references: { model: "sector_nodes", key: "sector_node_id" }, onDelete: "SET NULL", onUpdate: "CASCADE" },
      profile_image_id: { type: Sequelize.UUID, references: { model: "attachments", key: "attachment_id" }, onDelete: "SET NULL", onUpdate: "CASCADE" },
      full_name: { type: Sequelize.STRING(100), allowNull: false },
      email: { type: Sequelize.STRING(255), allowNull: false, unique: true },
      password: { type: Sequelize.STRING(255), allowNull: false },
      phone_number: { type: Sequelize.STRING(50) },
      profile_image: { type: Sequelize.STRING(255) },
      is_first_logged_in: { type: Sequelize.BOOLEAN, defaultValue: true },
      last_login_at: { type: Sequelize.DATE },
      password_changed_at: { type: Sequelize.DATE },
      is_active: { type: Sequelize.BOOLEAN, defaultValue: true },
      created_at: { type: Sequelize.DATE, defaultValue: Sequelize.fn("now") },
      updated_at: { type: Sequelize.DATE, defaultValue: Sequelize.fn("now") },
      otp: { type: Sequelize.STRING(10) },
      otp_expiry: { type: Sequelize.DATE },
      user_type_id: { type: Sequelize.UUID, references: { model: "user_types", key: "user_type_id" }, onDelete: "SET NULL", onUpdate: "CASCADE" },
    });
    await queryInterface.createTable("roles", {
      role_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal("gen_random_uuid()") },
      name: { type: Sequelize.STRING(100), allowNull: false },
      sector_node_id: { type: Sequelize.UUID, references: { model: "sector_nodes", key: "sector_node_id" }, onDelete: "SET NULL", onUpdate: "CASCADE" },
      copied_from_role_id: { type: Sequelize.UUID, references: { model: "roles", key: "role_id" }, onDelete: "SET NULL", onUpdate: "CASCADE" },
      description: { type: Sequelize.TEXT },
      is_active: { type: Sequelize.BOOLEAN, defaultValue: true },
      created_at: { type: Sequelize.DATE, defaultValue: Sequelize.fn("now") },
      updated_at: { type: Sequelize.DATE, defaultValue: Sequelize.fn("now") },
      deleted_at: { type: Sequelize.DATE },
    });
    await queryInterface.createTable("permissions", {
      permission_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal("gen_random_uuid()") },
      resource: { type: Sequelize.STRING(100), allowNull: false },
      action: { type: Sequelize.STRING(100), allowNull: false },
      is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      created_at: { type: Sequelize.DATE, defaultValue: Sequelize.fn("now") },
      updated_at: { type: Sequelize.DATE, defaultValue: Sequelize.fn("now") },
    });
    await queryInterface.createTable("role_permissions", {
      role_permission_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal("gen_random_uuid()") },
      role_id: { type: Sequelize.UUID, allowNull: false, references: { model: "roles", key: "role_id" }, onDelete: "CASCADE", onUpdate: "CASCADE" },
      permission_id: { type: Sequelize.UUID, allowNull: false, references: { model: "permissions", key: "permission_id" }, onDelete: "CASCADE", onUpdate: "CASCADE" },
      is_active: { type: Sequelize.BOOLEAN, defaultValue: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("now") },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("now") },
    });
    await queryInterface.createTable("user_roles", {
      user_role_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal("gen_random_uuid()") },
      user_id: { type: Sequelize.UUID, references: { model: "users", key: "user_id" }, onDelete: "CASCADE", onUpdate: "CASCADE" },
      role_id: { type: Sequelize.UUID, references: { model: "roles", key: "role_id" }, onDelete: "CASCADE", onUpdate: "CASCADE" },
      assigned_by: { type: Sequelize.UUID },
      assigned_at: { type: Sequelize.DATE, defaultValue: Sequelize.fn("now") },
      is_active: { type: Sequelize.BOOLEAN, defaultValue: true },
      created_at: { type: Sequelize.DATE, defaultValue: Sequelize.fn("now") },
      updated_at: { type: Sequelize.DATE, defaultValue: Sequelize.fn("now") },
    });
    await queryInterface.createTable("user_sessions", {
      session_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal("gen_random_uuid()") },
      user_id: { type: Sequelize.UUID, allowNull: false, references: { model: "users", key: "user_id" }, onDelete: "NO ACTION", onUpdate: "CASCADE" },
      ip: { type: Sequelize.STRING(64) },
      user_agent: { type: Sequelize.STRING(500) },
      device: { type: Sequelize.STRING(120) },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("now") },
      last_seen_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("now") },
      expires_at: { type: Sequelize.DATE, allowNull: false },
      ended_at: { type: Sequelize.DATE },
      end_reason: { type: Sequelize.STRING(30) },
      ended_by: { type: Sequelize.UUID },
    });
    await queryInterface.createTable("notifications", {
      notification_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal("gen_random_uuid()") },
      recipient_id: { type: Sequelize.UUID, allowNull: false, references: { model: "users", key: "user_id" }, onDelete: "NO ACTION", onUpdate: "CASCADE" },
      recipient_type: { type: Sequelize.STRING(50), allowNull: false },
      type: { type: Sequelize.STRING(50), allowNull: false },
      title: { type: Sequelize.STRING(255), allowNull: false },
      message: { type: Sequelize.TEXT, allowNull: false },
      related_entity_type: { type: Sequelize.STRING(50) },
      related_entity_id: { type: Sequelize.UUID },
      is_read: { type: Sequelize.BOOLEAN, defaultValue: false },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("now") },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("now") },
    });
    await queryInterface.createTable("audit_logs", {
      audit_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal("gen_random_uuid()") },
      occurred_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("now") },
      actor_id: { type: Sequelize.UUID },
      actor_name: { type: Sequelize.STRING(200) },
      actor_email: { type: Sequelize.STRING(255) },
      actor_sector_id: { type: Sequelize.UUID },
      session_id: { type: Sequelize.UUID },
      action: { type: Sequelize.STRING(80), allowNull: false },
      entity_type: { type: Sequelize.STRING(60) },
      entity_id: { type: Sequelize.UUID },
      entity_label: { type: Sequelize.STRING(300) },
      entity_sector_id: { type: Sequelize.UUID },
      changes: { type: Sequelize.JSONB },
      outcome: { type: Sequelize.STRING(10), allowNull: false },
      status_code: { type: Sequelize.INTEGER },
      message: { type: Sequelize.STRING(500) },
      method: { type: Sequelize.STRING(10) },
      path: { type: Sequelize.STRING(300) },
      ip: { type: Sequelize.STRING(64) },
      user_agent: { type: Sequelize.STRING(500) },
    });
    await queryInterface.createTable("forms", {
      form_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal("gen_random_uuid()") },
      slug: { type: Sequelize.STRING(80), allowNull: false, unique: true },
      code: { type: Sequelize.STRING(40) },
      name: { type: Sequelize.STRING(200), allowNull: false },
      name_am: { type: Sequelize.STRING(300) },
      description: { type: Sequelize.TEXT },
      description_am: { type: Sequelize.TEXT },
      is_active: { type: Sequelize.BOOLEAN, defaultValue: true },
      accepting: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      opens_at: { type: Sequelize.DATE },
      closes_at: { type: Sequelize.DATE },
      unique_field_key: { type: Sequelize.STRING(60) },
      success_message: { type: Sequelize.TEXT },
      success_message_am: { type: Sequelize.TEXT },
      closed_message: { type: Sequelize.TEXT },
      closed_message_am: { type: Sequelize.TEXT },
      created_by: { type: Sequelize.UUID },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("now") },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("now") },
    });
    await queryInterface.createTable("form_versions", {
      version_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal("gen_random_uuid()") },
      form_id: { type: Sequelize.UUID, allowNull: false, references: { model: "forms", key: "form_id" }, onDelete: "CASCADE", onUpdate: "CASCADE" },
      version_number: { type: Sequelize.INTEGER, allowNull: false },
      status: { type: Sequelize.STRING(10), allowNull: false, defaultValue: "draft" },
      definition: { type: Sequelize.JSONB, allowNull: false },
      change_note: { type: Sequelize.TEXT },
      published_at: { type: Sequelize.DATE },
      published_by: { type: Sequelize.UUID },
      created_by: { type: Sequelize.UUID },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("now") },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("now") },
    });
    await queryInterface.createTable("submissions", {
      submission_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal("gen_random_uuid()") },
      form_id: { type: Sequelize.UUID, allowNull: false, references: { model: "forms", key: "form_id" }, onDelete: "RESTRICT", onUpdate: "CASCADE" },
      version_id: { type: Sequelize.UUID, allowNull: false, references: { model: "form_versions", key: "version_id" }, onDelete: "NO ACTION", onUpdate: "CASCADE" },
      reference_no: { type: Sequelize.STRING(30), allowNull: false, unique: true },
      answers: { type: Sequelize.JSONB, allowNull: false },
      unique_value: { type: Sequelize.STRING(200) },
      search_text: { type: Sequelize.TEXT },
      client_key: { type: Sequelize.STRING(64) },
      ip: { type: Sequelize.STRING(64) },
      user_agent: { type: Sequelize.STRING(400) },
      language: { type: Sequelize.STRING(2) },
      submitted_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("now") },
    });
    await queryInterface.addIndex("submissions", ["form_id","unique_value"], { name: "submissions_form_unique_value", unique: true });
    await queryInterface.addIndex("submissions", ["form_id","client_key"], { name: "submissions_form_client_key", unique: true });
    await queryInterface.addIndex("submissions", ["form_id","submitted_at"], { name: "submissions_form_id_submitted_at" });
    await queryInterface.createTable("submission_files", {
      file_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal("gen_random_uuid()") },
      form_id: { type: Sequelize.UUID, allowNull: false, references: { model: "forms", key: "form_id" }, onDelete: "NO ACTION", onUpdate: "CASCADE" },
      submission_id: { type: Sequelize.UUID, references: { model: "submissions", key: "submission_id" }, onDelete: "SET NULL", onUpdate: "CASCADE" },
      field_key: { type: Sequelize.STRING(60), allowNull: false },
      upload_token: { type: Sequelize.STRING(64), allowNull: false },
      storage_key: { type: Sequelize.STRING(300), allowNull: false },
      original_name: { type: Sequelize.STRING(255), allowNull: false },
      mime_type: { type: Sequelize.STRING(120), allowNull: false },
      kind: { type: Sequelize.STRING(20), allowNull: false },
      size_bytes: { type: Sequelize.BIGINT, allowNull: false },
      ip: { type: Sequelize.STRING(64) },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn("now") },
    });
    await queryInterface.addIndex("submission_files", ["submission_id"], { name: "submission_files_submission_id" });
    await queryInterface.addIndex("submission_files", ["upload_token"], { name: "submission_files_upload_token" });

    // sector_nodes.head_id → users (users did not exist yet when sector_nodes was made)
    await queryInterface.addConstraint("sector_nodes", { fields: ["head_id"], type: "foreign key", name: "sector_nodes_head_id_fkey", references: { table: "users", field: "user_id" }, onDelete: "SET NULL", onUpdate: "CASCADE" });
    await queryInterface.sequelize.query(`CREATE UNIQUE INDEX sector_nodes_single_root ON sector_nodes ((true)) WHERE parent_id IS NULL AND deleted_at IS NULL`);

    // Account rules (as in the inspection system)
    await queryInterface.sequelize.query(`CREATE UNIQUE INDEX roles_global_name_unique ON roles (lower(name)) WHERE sector_node_id IS NULL AND deleted_at IS NULL`);
    await queryInterface.sequelize.query(`CREATE UNIQUE INDEX roles_sector_name_unique ON roles (sector_node_id, lower(name)) WHERE sector_node_id IS NOT NULL AND deleted_at IS NULL`);
    await queryInterface.addIndex("permissions", ["resource", "action"], { name: "permissions_resource_action_unique", unique: true });
    await queryInterface.addIndex("role_permissions", ["role_id", "permission_id"], { name: "role_permissions_role_permission_unique", unique: true });
    await queryInterface.addIndex("user_roles", ["user_id", "role_id"], { name: "user_roles_user_role_unique", unique: true });
    await queryInterface.addIndex("user_sessions", ["user_id"], { name: "user_sessions_user_id" });
    await queryInterface.addIndex("notifications", ["recipient_id", "is_read"], { name: "notifications_recipient_read" });

    // Audit log look-ups
    await queryInterface.addIndex("audit_logs", ["occurred_at"], { name: "audit_logs_occurred_at" });
    await queryInterface.addIndex("audit_logs", ["actor_id", "occurred_at"], { name: "audit_logs_actor" });
    await queryInterface.addIndex("audit_logs", ["entity_id"], { name: "audit_logs_entity" });
    await queryInterface.addIndex("audit_logs", ["action"], { name: "audit_logs_action" });

    // Form versions: numbers unique per form; at most one draft and one published version
    await queryInterface.addIndex("form_versions", ["form_id", "version_number"], { name: "form_versions_form_number_unique", unique: true });
    await queryInterface.sequelize.query(`CREATE UNIQUE INDEX form_versions_one_draft ON form_versions (form_id) WHERE status = 'draft'`);
    await queryInterface.sequelize.query(`CREATE UNIQUE INDEX form_versions_one_published ON form_versions (form_id) WHERE status = 'published'`);
    await queryInterface.sequelize.query(`ALTER TABLE form_versions ADD CONSTRAINT form_versions_status_check CHECK (status IN ('draft', 'published', 'retired'))`);

    // Reference numbers shown to applicants: VR-000001, VR-000002 …
    await queryInterface.sequelize.query(`CREATE SEQUENCE submission_ref_seq START 1`);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`DROP SEQUENCE IF EXISTS submission_ref_seq`);
    await queryInterface.removeConstraint("sector_nodes", "sector_nodes_head_id_fkey");
    for (const t of ["submission_files", "submissions", "form_versions", "forms", "audit_logs", "notifications", "user_sessions", "user_roles", "role_permissions", "permissions", "roles", "users", "attachments", "user_types", "sector_nodes"]) {
      await queryInterface.dropTable(t);
    }
  },
};
