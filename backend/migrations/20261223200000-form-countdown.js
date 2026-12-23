"use strict";
/** forms.show_countdown: whether the public page counts down to the opening or closing time. Off unless an admin turns it on. */
module.exports = {
  up: (queryInterface, Sequelize) => queryInterface.addColumn("forms", "show_countdown", { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false }),
  down: (queryInterface) => queryInterface.removeColumn("forms", "show_countdown"),
};
