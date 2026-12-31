/* =====================================================
   SETTINGS OF THE LIVE APPLICATION
   Workers, clients and supplies come from the database.
   ===================================================== */

/* true = real application with server and database. false = demo with sample data. */
const LIVE = true;

function day(offset) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
}

const WORK_TYPES = ["Home Nurse", "Elder Care", "Patient Care", "House Maid", "Cook", "Baby Care", "Driver", "Security Guard", "Office Staff", "Hospital Attender"];
const WORK_TIMES = ["Day Shift", "Night Shift", "12 Hours", "24 Hours Live-in", "Part Time"];

const workers = [], clients = [], supplies = [], links = [];
