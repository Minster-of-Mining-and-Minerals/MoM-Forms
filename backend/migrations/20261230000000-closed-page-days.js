"use strict";
/** forms.closed_page_days: how many days after closes_at the link says "This form is closed" before it answers "page not found". 0 = at once. */
module.exports = {
  up: (queryInterface, Sequelize) => queryInterface.addColumn("forms", "closed_page_days", { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 }),
  down: (queryInterface) => queryInterface.removeColumn("forms", "closed_page_days"),
};
