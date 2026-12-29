"use strict";
/**
 * What to add and remove so that a person has the `wanted` forms.
 * `editable`: the forms the signed-in person may give or take away (null = all). Forms outside it
 * are left as they are, and asking for one that is not there yet is refused.
 */
const planAssignments = (current, wanted, editable = null) => {
  const have = new Set(current);
  const want = new Set(wanted);
  const may = editable && new Set(editable);
  const add = [...want].filter((id) => !have.has(id));
  return {
    add: add.filter((id) => !may || may.has(id)),
    remove: [...have].filter((id) => !want.has(id) && (!may || may.has(id))),
    refused: add.filter((id) => may && !may.has(id)),
  };
};

module.exports = { planAssignments };
