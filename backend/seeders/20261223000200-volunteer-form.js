"use strict";
/**
 * The first form: registration of volunteer professionals (Ministry of Mines announcement).
 * Added once (when it is not there yet); after that it is edited in the app.
 * Opens Thu 24 Dec 2026 08:30 and closes Wed 30 Dec 2026 17:30, Ethiopia time (5 working days).
 */
const { v4: uuidv4 } = require("uuid");
const { validateDefinition } = require("../utils/formDefinition");
const { freeShortId } = require("../utils/shortId");

// Its address before forms had short IDs; it still redirects to the form
const LEGACY_SLUG = "volunteer-professionals";

const opt = (value, label, label_am) => ({ value, label, label_am });

const definition = {
  sections: [
    {
      key: "personal",
      number: "1",
      title: "Personal information",
      title_am: "የግል መረጃ",
      fields: [
        { key: "full_name", type: "text", label: "Full name", label_am: "ሙሉ ስም", required: true, max_length: 150, help: "Name, father's name and grandfather's name", help_am: "ስም፣ የአባት ስም እና የአያት ስም" },
        { key: "phone", type: "phone", label: "Phone number", label_am: "ስልክ ቁጥር", required: true, help: "e.g. 0911 223344. One registration per phone number.", help_am: "ለምሳሌ 0911 223344። በአንድ ስልክ ቁጥር አንድ ጊዜ ብቻ መመዝገብ ይቻላል።" },
        { key: "email", type: "email", label: "Email", label_am: "ኢሜይል", required: false },
        {
          key: "region",
          type: "select",
          display: "dropdown",
          label: "Region / city administration",
          label_am: "ክልል / ከተማ አስተዳደር",
          required: true,
          options: [
            opt("addis_ababa", "Addis Ababa", "አዲስ አበባ"),
            opt("afar", "Afar", "አፋር"),
            opt("amhara", "Amhara", "አማራ"),
            opt("benishangul_gumuz", "Benishangul-Gumuz", "ቤኒሻንጉል ጉሙዝ"),
            opt("central_ethiopia", "Central Ethiopia", "ማዕከላዊ ኢትዮጵያ"),
            opt("dire_dawa", "Dire Dawa", "ድሬዳዋ"),
            opt("gambela", "Gambela", "ጋምቤላ"),
            opt("harari", "Harari", "ሐረሪ"),
            opt("oromia", "Oromia", "ኦሮሚያ"),
            opt("sidama", "Sidama", "ሲዳማ"),
            opt("somali", "Somali", "ሶማሌ"),
            opt("south_ethiopia", "South Ethiopia", "ደቡብ ኢትዮጵያ"),
            opt("south_west_ethiopia", "South West Ethiopia Peoples", "ደቡብ ምዕራብ ኢትዮጵያ ሕዝቦች"),
            opt("tigray", "Tigray", "ትግራይ"),
          ],
        },
        { key: "city", type: "text", label: "City / town", label_am: "ከተማ", required: true, max_length: 100 },
      ],
    },
    {
      key: "education",
      number: "2",
      title: "Education",
      title_am: "ትምህርት",
      fields: [
        {
          key: "field_of_study",
          type: "select",
          label: "Field of study",
          label_am: "የትምህርት መስክ",
          required: true,
          options: [
            opt("geology", "Geology", "ጂኦሎጂ"),
            opt("geophysics", "Geophysics", "ጂኦፊዚክስ"),
            opt("mineral_engineering", "Mineral Engineering", "ማዕድን ምህንድስና"),
            opt("petroleum_engineering", "Petroleum Engineering", "ፔትሮሊየም ምህንድስና"),
            opt("mineral_economics", "Mineral Economics", "ማዕድን ኢኮኖሚክስ"),
            opt("other", "Other related field", "ሌላ ተዛማጅ መስክ"),
          ],
        },
        { key: "field_other", type: "text", label: "Name of the related field", label_am: "የተዛማጅ መስኩ ስም", required: true, max_length: 150, show_if: { field: "field_of_study", in: ["other"] } },
        {
          key: "education_level",
          type: "select",
          label: "Education level",
          label_am: "የትምህርት ደረጃ",
          required: true,
          options: [
            opt("diploma", "Diploma", "ዲፕሎማ"),
            opt("bachelor", "Bachelor's degree", "የመጀመሪያ ዲግሪ"),
            opt("master", "Master's degree", "ሁለተኛ ዲግሪ"),
            opt("phd", "PhD", "ሦስተኛ ዲግሪ (ፒኤችዲ)"),
          ],
        },
        { key: "institution", type: "text", label: "Institution (university / college)", label_am: "የተማሩበት ተቋም (ዩኒቨርሲቲ / ኮሌጅ)", required: true, max_length: 200 },
        { key: "graduation_year", type: "number", label: "Graduation year (G.C.)", label_am: "የተመረቁበት ዓመት (በፈረንጆች)", required: true, integer: true, min: 1960, max: 2027, help: "e.g. 2018", help_am: "ለምሳሌ 2018" },
      ],
    },
    {
      key: "experience",
      number: "3",
      title: "Work experience",
      title_am: "የሥራ ልምድ",
      fields: [
        { key: "years_experience", type: "number", label: "Years of work experience", label_am: "የሥራ ልምድ (በዓመት)", required: true, integer: true, min: 0, max: 60, unit: "years", help: "Write 0 if you have no work experience yet.", help_am: "የሥራ ልምድ ከሌለዎት 0 ይጻፉ።" },
      ],
    },
    {
      key: "documents",
      number: "4",
      title: "Documents",
      title_am: "ሰነዶች",
      description: "PDF, JPG or PNG, up to 5 MB each.",
      description_am: "PDF፣ JPG ወይም PNG፣ እያንዳንዱ እስከ 5 MB።",
      fields: [
        { key: "cv", type: "file", label: "CV", label_am: "የሥራ ታሪክ (CV)", required: true, accept: ["document", "image"], max_files: 1, max_size_mb: 5 },
        { key: "degree", type: "file", label: "Degree / diploma certificate", label_am: "የዲግሪ / ዲፕሎማ ማስረጃ", required: true, accept: ["document", "image"], max_files: 2, max_size_mb: 5 },
        { key: "id_card", type: "file", label: "ID card (kebele ID, Fayda or passport)", label_am: "መታወቂያ (የቀበሌ፣ ፋይዳ ወይም ፓስፖርት)", required: true, accept: ["document", "image"], max_files: 2, max_size_mb: 5, help: "Front and back if needed.", help_am: "አስፈላጊ ከሆነ የፊትና የኋላ ገጽ።" },
      ],
    },
    {
      key: "agreement",
      number: "5",
      title: "Agreement",
      title_am: "ስምምነት",
      fields: [
        {
          key: "consent",
          type: "consent",
          label: "Use of my information",
          label_am: "የመረጃዬ አጠቃቀም",
          required: true,
          text: "I confirm that the information I gave is true, and I agree that the Ministry of Mines may use it for this volunteer registration.",
          text_am: "የሰጠሁት መረጃ እውነት መሆኑን አረጋግጣለሁ፤ ማዕድን ሚኒስቴር መረጃዬን ለዚህ የበጎ ፈቃደኞች ምዝገባ እንዲጠቀምበት እስማማለሁ።",
        },
      ],
    },
  ],
};

module.exports = {
  definition,
  async up(queryInterface) {
    const q = queryInterface.sequelize;
    const [[exists]] = await q.query(`SELECT form_id FROM forms WHERE legacy_slug = :slug`, { replacements: { slug: LEGACY_SLUG } });
    if (exists) return;
    const { value, errors } = validateDefinition(definition, { forPublish: true });
    if (errors.length) throw new Error(`Volunteer form definition: ${errors.join("; ")}`);

    const formId = uuidv4();
    const slug = await freeShortId(async (id) => (await q.query(`SELECT 1 FROM forms WHERE slug = :id`, { replacements: { id } }))[0].length > 0);
    const t = await q.transaction();
    try {
      await q.query(
        `INSERT INTO forms (form_id, slug, legacy_slug, code, name, name_am, description, description_am, is_active, accepting, opens_at, closes_at, unique_field_key,
                            success_message, success_message_am, created_at, updated_at)
         VALUES (:id, :slug, :legacy, 'VOL-2026', :name, :name_am, :desc, :desc_am, true, true, :opens, :closes, 'phone', :ok, :ok_am, now(), now())`,
        {
          replacements: {
            id: formId,
            slug,
            legacy: LEGACY_SLUG,
            name: "Volunteer professionals registration",
            name_am: "የበጎ ፈቃደኛ ባለሙያዎች ምዝገባ",
            desc: "Registration of volunteer professionals in geology, geophysics, mineral and petroleum engineering, mineral economics and related fields.",
            desc_am: "በጂኦሎጂ፣ ጂኦፊዚክስ፣ ማዕድንና ፔትሮሊየም ምህንድስና፣ ማዕድን ኢኮኖሚክስ እና ተዛማጅ መስኮች የበጎ ፈቃደኛ ባለሙያዎች ምዝገባ።",
            opens: "2026-12-24T05:30:00.000Z", // 08:30 Ethiopia time
            closes: "2026-12-30T14:30:00.000Z", // 17:30 Ethiopia time
            ok: "Thank you. Your registration was received. Keep your reference number.",
            ok_am: "እናመሰግናለን። ምዝገባዎ ደርሶናል። የመለያ ቁጥርዎን ይያዙ።",
          },
          transaction: t,
        },
      );
      await q.query(
        `INSERT INTO form_versions (version_id, form_id, version_number, status, definition, change_note, published_at, created_at, updated_at)
         VALUES (:id, :form, 1, 'published', CAST(:def AS jsonb), 'First version', now(), now(), now())`,
        { replacements: { id: uuidv4(), form: formId, def: JSON.stringify(value) }, transaction: t },
      );
      await t.commit();
      console.log(`[seed] Volunteer form added: /f/${slug}`);
    } catch (e) {
      await t.rollback();
      throw e;
    }
  },
  async down() {},
};
