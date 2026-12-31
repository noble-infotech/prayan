<?php
/* =====================================================
   PRYAN HOME CARE - SERVER
   Every request comes here: api/index.php?a=ACTION
   Everything needs the owner login, except the client form:
   a client opens it with the private link from the owner.
   ===================================================== */
declare(strict_types=1);
require __DIR__ . '/lib.php';

const WORK_TYPES = ['Home Nurse', 'Elder Care', 'Patient Care', 'House Maid', 'Cook', 'Baby Care', 'Driver', 'Security Guard', 'Office Staff', 'Hospital Attender'];
const WORK_TIMES = ['Day Shift', 'Night Shift', '12 Hours', '24 Hours Live-in', 'Part Time'];
const GENDERS = ['Female', 'Male'];
const REASONS = ['Family reason', 'Health problem', 'Salary problem', 'Got another job', 'Client not satisfied', 'Stopped without telling', 'Other'];
const FILES = ['photo' => 'photo', 'aadhaarFront' => 'aadhaar_front', 'aadhaarBack' => 'aadhaar_back', 'voiceFile' => 'voice'];
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const SOUND_TYPES = ['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/x-hx-aac-adts', 'audio/ogg', 'application/ogg', 'audio/wav', 'audio/x-wav', 'audio/webm', 'audio/amr', 'audio/3gpp', 'video/mp4', 'video/webm', 'video/3gpp'];
const IDLE_SECONDS = 8 * 3600;
const LINK_DAYS = 30;
const COMMON_PER_DAY = 100; /* stops someone from filling the list with false forms */

function stop(string $message, int $code = 422): never { throw new Problem($message, $code); }
function reply(array $data, int $code = 200): never
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/* ---------- Database helpers ---------- */
function run(string $sql, array $with = []): PDOStatement
{
    global $db;
    $q = $db->prepare($sql);
    $q->execute($with);
    return $q;
}
function row(string $sql, array $with = []): ?array { return run($sql, $with)->fetch() ?: null; }
function insert(string $table, array $data): int
{
    global $db;
    $cols = array_keys($data);
    run("INSERT INTO $table (" . implode(',', $cols) . ') VALUES (' . implode(',', array_fill(0, count($cols), '?')) . ')', array_values($data));
    return (int) $db->lastInsertId();
}
function change(string $table, int $id, array $data): void
{
    if ($data) run("UPDATE $table SET " . implode(',', array_map(fn($c) => "$c=?", array_keys($data))) . ' WHERE id=?', [...array_values($data), $id]);
}

/* ---------- Reading what the owner typed ---------- */
function text(string $key, int $max, string $needed = ''): string
{
    $v = $_POST[$key] ?? '';
    $v = is_string($v) ? trim($v) : '';
    if (!mb_check_encoding($v, 'UTF-8')) stop('Some letters could not be read');
    if ($v === '' && $needed) stop($needed);
    if (mb_strlen($v) > $max) stop("Text is too long. Use $max letters or less.");
    return $v;
}
function pick(string $key, array $list): string
{
    $v = $_POST[$key] ?? '';
    if (!in_array($v, $list, true)) stop('Choose a correct value');
    return $v;
}
function phone(string $key, string $needed = ''): string
{
    $v = preg_replace('/^(91|0)(?=\d{10}$)/', '', preg_replace('/\D/', '', text($key, 20, $needed)));
    if ($v !== '' && !preg_match('/^[6-9]\d{9}$/', $v)) stop('Enter a 10 digit mobile number');
    return $v;
}
function number(string $key, int $min, int $max, string $message): ?int
{
    $v = text($key, 12);
    if ($v === '') return null;
    $n = filter_var($v, FILTER_VALIDATE_INT, ['options' => ['min_range' => $min, 'max_range' => $max]]);
    if ($n === false) stop($message);
    return $n;
}
function isDate(string $v): bool { $d = DateTime::createFromFormat('!Y-m-d', $v); return $d && $d->format('Y-m-d') === $v; }
function dateOf(string $key, string $needed = ''): ?string
{
    $v = text($key, 10, $needed);
    if ($v === '') return null;
    if (!isDate($v)) stop('Choose a correct date');
    return $v;
}
/* PRY-W-001 is number 1 in the workers table */
function code(string $letter, int|string $id): string { return sprintf('PRY-%s-%03d', $letter, $id); }
function idOf(string $key, string $letter): int
{
    $v = $_POST[$key] ?? '';
    if (!is_string($v) || !preg_match("/^PRY-$letter-(\d{3,9})$/", $v, $m)) stop('Record not found', 404);
    return (int) $m[1];
}
function find(string $table, int $id): array
{
    /* Locked, so two open windows cannot supply the same worker */
    $alive = $table === 'supplies' ? '' : ' AND deleted=0';
    return row("SELECT * FROM $table WHERE id=?$alive FOR UPDATE", [$id]) ?? stop('Record not found', 404);
}

/* ---------- Uploaded files ---------- */
function takeFiles(): array
{
    $done = [];
    foreach (FILES as $key => $column) {
        $f = $_FILES[$key] ?? null;
        if (!$f || is_array($f['error']) || $f['error'] === UPLOAD_ERR_NO_FILE) continue;
        if (in_array($f['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) || $f['size'] > 15 * 1048576) stop('A file is too big. Use a file below 15 MB.');
        if ($f['error'] !== UPLOAD_ERR_OK) stop('A file could not be uploaded. Try again.');
        $sound = $key === 'voiceFile';
        if (!in_array(typeOf($f['tmp_name']), $sound ? SOUND_TYPES : IMAGE_TYPES, true)) stop($sound ? 'Please choose a sound file' : 'Please choose a JPG, PNG or WEBP image');
        $done[$column] = $f['tmp_name'];
    }
    return $done;
}
function typeOf(string $path): string { return strtolower((string) (new finfo(FILEINFO_MIME_TYPE))->file($path)); }
/* Files get a random name and stay in the private folder */
function storeFiles(array $files): array
{
    global $stored;
    foreach ($files as $column => $tmp) {
        $name = bin2hex(random_bytes(16));
        if (!move_uploaded_file($tmp, UPLOAD_DIR . '/' . $name)) stop('A file could not be saved on the server', 500);
        $stored[] = $name;
        $files[$column] = $name;
    }
    return $files;
}
function removeFiles(array $names): void
{
    foreach ($names as $n) if (preg_match('/^[a-f0-9]{32}$/', $n)) @unlink(UPLOAD_DIR . '/' . $n);
}
function sendFile(): never
{
    $column = FILES[$_GET['k'] ?? ''] ?? stop('File not found', 404);
    $name = row("SELECT $column AS f FROM workers WHERE id=? AND deleted=0", [(int) ($_GET['w'] ?? 0)])['f'] ?? '';
    $path = UPLOAD_DIR . '/' . $name;
    if ($name === '' || !is_file($path)) stop('File not found', 404);
    $size = filesize($path); $from = 0; $to = $size - 1;
    /* iPhone plays sound only when parts of a file can be asked for */
    if (preg_match('/^bytes=(\d*)-(\d*)$/', $_SERVER['HTTP_RANGE'] ?? '', $m) && ($m[1] !== '' || $m[2] !== '')) {
        if ($m[1] === '') $from = max(0, $size - (int) $m[2]);
        else { $from = (int) $m[1]; if ($m[2] !== '') $to = min($to, (int) $m[2]); }
        if ($from > $to) { http_response_code(416); header("Content-Range: bytes */$size"); exit; }
        http_response_code(206);
        header("Content-Range: bytes $from-$to/$size");
    }
    $type = typeOf($path);
    if ($column === 'voice') $type = str_replace(['video/', 'application/'], 'audio/', $type);
    header("Content-Type: $type");
    header('Content-Length: ' . ($to - $from + 1));
    header('Accept-Ranges: bytes');
    header('X-Content-Type-Options: nosniff');
    header("Content-Security-Policy: default-src 'none'; sandbox");
    header('Cache-Control: private, no-store');
    $h = fopen($path, 'rb');
    fseek($h, $from);
    for ($left = $to - $from + 1; $left > 0 && !feof($h); $left -= 65536) echo fread($h, min(65536, $left));
    exit;
}

/* ---------- All records, in the shape the pages use ---------- */
function records(): array
{
    $url = fn(array $w, string $key) => $w[FILES[$key]] === '' ? '' : "api/index.php?a=file&w={$w['id']}&k=$key&v=" . substr($w[FILES[$key]], 0, 8);
    $next = fn(string $table) => (int) row("SELECT COALESCE(MAX(id),0)+1 AS n FROM $table")['n'];
    return [
        'workers' => array_map(fn($w) => [
            'id' => code('W', $w['id']), 'name' => $w['name'], 'phone' => $w['phone'], 'whatsapp' => $w['whatsapp'], 'age' => $w['age'] ?? '',
            'gender' => $w['gender'], 'address' => $w['address'], 'place' => $w['place'], 'qualification' => $w['qualification'], 'experience' => $w['experience'],
            'workType' => $w['work_type'], 'workTime' => $w['work_time'], 'salary' => $w['salary'] ?? '', 'status' => $w['status'], 'added' => $w['added'],
            'photo' => $url($w, 'photo'), 'aadhaarFront' => $url($w, 'aadhaarFront'), 'aadhaarBack' => $url($w, 'aadhaarBack'), 'voiceFile' => $url($w, 'voiceFile'), 'past' => [],
        ], run('SELECT * FROM workers WHERE deleted=0 ORDER BY id')->fetchAll()),
        'clients' => array_map(fn($c) => [
            'id' => code('C', $c['id']), 'name' => $c['name'], 'phone' => $c['phone'], 'whatsapp' => $c['whatsapp'], 'address' => $c['address'], 'place' => $c['place'],
            'service' => $c['service'], 'gender' => $c['gender'], 'workTime' => $c['work_time'], 'salary' => $c['salary'] ?? '', 'startDate' => $c['start_date'] ?? '',
            'notes' => $c['notes'], 'status' => $c['status'], 'enquiryDate' => $c['enquiry_date'], 'byLink' => (bool) $c['by_link'],
        ], run('SELECT c.*, EXISTS(SELECT 1 FROM client_links l WHERE l.client_id=c.id) AS by_link FROM clients c WHERE deleted=0 ORDER BY id')->fetchAll()),
        'links' => array_map(fn($l) => ['id' => (int) $l['id'], 'token' => $l['token'], 'name' => $l['name'], 'phone' => $l['phone'], 'created' => $l['created'],
            'lastDay' => lastDay($l), 'expired' => lastDay($l) < date('Y-m-d'), 'clientId' => $l['client_id'] ? code('C', $l['client_id']) : '',
        ], run("SELECT * FROM client_links WHERE name<>'' ORDER BY id DESC")->fetchAll()),
        'common' => row("SELECT token FROM client_links WHERE name=''")['token'] ?? '',
        'supplies' => array_map(fn($s) => [
            'id' => code('S', $s['id']), 'clientId' => code('C', $s['client_id']), 'workerId' => code('W', $s['worker_id']), 'date' => $s['supply_date'], 'endDate' => $s['end_date'] ?? '',
            'salary' => $s['salary'], 'workTime' => $s['work_time'], 'status' => $s['status'], 'reason' => $s['reason'], 'replace' => $s['replace_state'],
            'replacedBy' => $s['replaced_by'] ? code('S', $s['replaced_by']) : '',
        ], run('SELECT * FROM supplies ORDER BY id')->fetchAll()),
        'next' => ['W' => code('W', $next('workers')), 'C' => code('C', $next('clients'))],
    ];
}
function clientStatus(int $id): void
{
    $has = fn(string $where) => (bool) row("SELECT id FROM supplies WHERE client_id=? AND $where LIMIT 1", [$id]);
    change('clients', $id, ['status' => $has("replace_state='needed'") ? 'Pending' : ($has("status='Working'") ? 'Supplied' : 'Completed')]);
}

/* ---------- What the owner can do ---------- */
function saveWorker(): string
{
    $id = isset($_POST['id']) ? idOf('id', 'W') : 0;
    $old = $id ? find('workers', $id) : null;
    $data = [
        'name' => text('name', 100, 'Enter the worker name'), 'phone' => phone('phone', 'Enter the phone number'), 'whatsapp' => phone('whatsapp'),
        'age' => number('age', 18, 75, 'Age must be 18 to 75'), 'gender' => pick('gender', GENDERS), 'address' => text('address', 500), 'place' => text('place', 100),
        'qualification' => text('qualification', 150), 'experience' => text('experience', 100), 'work_type' => pick('workType', WORK_TYPES), 'work_time' => pick('workTime', WORK_TIMES),
        'salary' => number('salary', 0, 9999999, 'Enter a correct amount'),
    ];
    $data['whatsapp'] = $data['whatsapp'] ?: $data['phone'];
    /* A new worker is always Available. Supply and Left from Client change it after that. */
    $busy = $id && row("SELECT id FROM supplies WHERE worker_id=? AND status='Working'", [$id]);
    $data['status'] = !$id ? 'Available' : ($busy ? 'Working' : pick('status', ['Available', 'Left from Client', ...($old['status'] === 'Working' ? ['Working'] : [])]));
    $files = storeFiles(takeFiles());
    if (!$id) return code('W', insert('workers', $data + $files + ['added' => date('Y-m-d')]));
    change('workers', $id, $data + $files);
    global $unused;
    $unused = array_values(array_intersect_key($old, $files));
    return code('W', $id);
}
/* A service from the list, or the client's own words after choosing Other */
function service(): string
{
    if (($_POST['service'] ?? '') !== 'Other') return pick('service', WORK_TYPES);
    $own = text('serviceOther', 40, 'Enter the service needed');
    foreach (WORK_TYPES as $t) if (mb_strtolower($t) === mb_strtolower($own)) return $t;
    return $own;
}
/* The client details from the form, used for the owner and for the client link */
function clientData(): array
{
    $data = [
        'name' => text('name', 100, 'Enter the name'), 'phone' => phone('phone', 'Enter the phone number'), 'whatsapp' => phone('whatsapp'),
        'address' => text('address', 500), 'place' => text('place', 100), 'service' => service(), 'gender' => pick('gender', GENDERS),
        'work_time' => pick('workTime', WORK_TIMES), 'salary' => number('salary', 0, 9999999, 'Enter a correct amount'), 'start_date' => dateOf('startDate'), 'notes' => text('notes', 1000),
    ];
    $data['whatsapp'] = $data['whatsapp'] ?: $data['phone'];
    return $data;
}
function newClient(): int { return insert('clients', clientData() + ['status' => 'Pending', 'enquiry_date' => date('Y-m-d')]); }
function saveClient(): string
{
    if (!isset($_POST['id'])) return code('C', newClient());
    $id = idOf('id', 'C');
    find('clients', $id);
    $data = clientData();
    if (!row("SELECT id FROM supplies WHERE client_id=? AND status='Working'", [$id])) {
        $data['status'] = pick('status', ['Pending', 'Completed', 'Cancelled']);
        if ($data['status'] !== 'Pending') run("UPDATE supplies SET replace_state='' WHERE client_id=? AND replace_state='needed'", [$id]);
    }
    change('clients', $id, $data);
    return code('C', $id);
}
/* The number stays used, but all personal details and files are erased */
function removeRecord(string $table, string $letter): string
{
    global $unused;
    $id = idOf('id', $letter);
    $old = find($table, $id);
    $column = $table === 'workers' ? 'worker_id' : 'client_id';
    if (row("SELECT id FROM supplies WHERE $column=? LIMIT 1", [$id])) stop('This record has supply history, so it cannot be deleted. Change the status instead.');
    $blank = ['name' => '', 'phone' => '', 'whatsapp' => '', 'address' => '', 'place' => '', 'deleted' => 1];
    if ($table === 'workers') {
        $unused = array_values(array_intersect_key($old, array_flip(FILES)));
        $blank += array_fill_keys(array_values(FILES), '') + ['qualification' => '', 'experience' => '', 'age' => null];
    } else {
        $blank += ['notes' => ''];
        run('DELETE FROM client_links WHERE client_id=?', [$id]);
    }
    change($table, $id, $blank);
    return '';
}
function supply(): string
{
    $client = find('clients', idOf('client', 'C'));
    $worker = find('workers', idOf('worker', 'W'));
    if ($worker['status'] !== 'Available') stop('This worker is not available now. Choose another worker.');
    $date = dateOf('date', 'Select the supply date');
    $salary = number('salary', 0, 9999999, 'Enter a correct amount') ?? stop('Enter the salary');
    $time = pick('workTime', WORK_TIMES);
    $waiting = run("SELECT id FROM supplies WHERE client_id=? AND replace_state='needed' ORDER BY id FOR UPDATE", [$client['id']])->fetchAll(PDO::FETCH_COLUMN);
    $id = insert('supplies', ['client_id' => $client['id'], 'worker_id' => $worker['id'], 'supply_date' => $date, 'salary' => $salary, 'work_time' => $time, 'status' => 'Working']);
    if ($waiting) {
        $wanted = ($_POST['replace'] ?? '') !== '' ? idOf('replace', 'S') : 0;
        change('supplies', in_array($wanted, array_map('intval', $waiting), true) ? $wanted : (int) $waiting[0], ['replace_state' => 'done', 'replaced_by' => $id]);
    }
    change('workers', (int) $worker['id'], ['status' => 'Working']);
    clientStatus((int) $client['id']);
    return code('S', $id);
}
function endSupply(): string
{
    $s = find('supplies', idOf('id', 'S'));
    if ($s['status'] !== 'Working') stop('This work is already finished');
    $status = pick('status', ['Left', 'Completed']);
    $end = dateOf('endDate', 'Select the last working date');
    if ($end < $s['supply_date'] || $end > max(date('Y-m-d'), $s['supply_date'])) stop('Choose a date from the supply date to today');
    $left = $status === 'Left';
    change('supplies', (int) $s['id'], ['status' => $status, 'end_date' => $end, 'reason' => $left ? pick('reason', REASONS) : '',
        'replace_state' => $left && ($_POST['replace'] ?? '') === 'Yes' ? 'needed' : '']);
    change('workers', (int) $s['worker_id'], ['status' => $left ? 'Left from Client' : 'Available']);
    clientStatus((int) $s['client_id']);
    return code('S', $s['id']);
}
function setNeed(): string
{
    $s = find('supplies', idOf('id', 'S'));
    if ($s['status'] !== 'Left' || $s['replaced_by']) stop('This alert is already closed');
    change('supplies', (int) $s['id'], ['replace_state' => ($_POST['on'] ?? '') === '1' ? 'needed' : '']);
    clientStatus((int) $s['client_id']);
    return code('S', $s['id']);
}

/* ---------- Client links ---------- */
function lastDay(array $link): string { return date('Y-m-d', strtotime($link['created'] . ' +' . LINK_DAYS . ' days')); }
function newLink(): string
{
    return (string) insert('client_links', ['token' => bin2hex(random_bytes(16)), 'name' => text('name', 100, 'Enter the client name'), 'phone' => phone('phone'), 'created' => date('Y-m-d')]);
}
/* One link for everybody. It is the row without a name. A new one stops the old one. */
function commonLink(): string
{
    run("DELETE FROM client_links WHERE name=''");
    if (($_POST['on'] ?? '') === '1') insert('client_links', ['token' => bin2hex(random_bytes(16)), 'name' => '', 'created' => date('Y-m-d')]);
    return '';
}
function removeLink(): string
{
    if (!run("DELETE FROM client_links WHERE id=? AND client_id IS NULL AND name<>''", [(int) text('id', 10)])->rowCount()) stop('This form was already received. Refresh the page.');
    return '';
}
/* The link opens the empty form only. It never shows saved details of any client. A client's own link works one time, the common link many times. */
function openLink(mixed $token, string $lock = ''): array
{
    $l = is_string($token) && preg_match('/^[a-f0-9]{32}$/', $token) ? row("SELECT * FROM client_links WHERE token=? $lock", [$token]) : null;
    if (!$l) stop('This link is not correct or was cancelled. Please ask Pryan Home Care for a new link.', 404);
    if ($l['client_id']) stop('Your details were already sent. Pryan Home Care will contact you.', 409);
    if ($l['name'] !== '' && lastDay($l) < date('Y-m-d')) stop('This link is too old. Please ask Pryan Home Care for a new link.', 410);
    return $l;
}
function sendForm(): void
{
    $l = openLink($_POST['link'] ?? '', 'FOR UPDATE');
    if ($l['name'] !== '') { change('client_links', (int) $l['id'], ['client_id' => newClient()]); return; }
    if ((int) row("SELECT COUNT(*) AS n FROM client_links WHERE common=1 AND created=?", [date('Y-m-d')])['n'] >= COMMON_PER_DAY) stop('Too many forms were sent today. Please try again tomorrow.', 429);
    $id = newClient();
    insert('client_links', ['token' => bin2hex(random_bytes(16)), 'name' => text('name', 100), 'phone' => phone('phone'), 'created' => date('Y-m-d'), 'client_id' => $id, 'common' => 1]);
}

/* ---------- Login ---------- */
/* Changing the password logs out every other phone and computer */
function mark(string $hash): string { return hash('sha256', $hash); }
function login(): void
{
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    $since = date('Y-m-d H:i:s', time() - 900);
    run('DELETE FROM login_tries WHERE tried_at<?', [$since]);
    if ((int) row('SELECT COUNT(*) AS n FROM login_tries WHERE ip=?', [$ip])['n'] >= 8) stop('Too many wrong tries. Please wait 15 minutes.', 429);
    $o = row('SELECT * FROM owner WHERE id=1');
    $user = is_string($_POST['username'] ?? null) ? trim($_POST['username']) : '';
    if (strtolower($user) === OLD_SPELLING) $user = 'pryan';
    $pass = is_string($_POST['password'] ?? null) ? $_POST['password'] : '';
    $right = $o && password_verify($pass, $o['password_hash']);
    if (!$right || mb_strtolower($user) !== mb_strtolower($o['username'])) {
        insert('login_tries', ['ip' => $ip, 'tried_at' => date('Y-m-d H:i:s')]);
        stop('Username or password is wrong', 403);
    }
    if (in_array($pass, SAMPLE_PASSWORDS, true) && !is_local()) stop('The sample password is not allowed on the internet. Read SETUP-GUIDE.txt.', 403);
    run('DELETE FROM login_tries WHERE ip=?', [$ip]);
    session_regenerate_id(true);
    $_SESSION = ['owner' => mark($o['password_hash']), 'seen' => time(), 'token' => bin2hex(random_bytes(32))];
}
function password(array $owner): void
{
    $new = is_string($_POST['new'] ?? null) ? $_POST['new'] : '';
    if (!password_verify(is_string($_POST['old'] ?? null) ? $_POST['old'] : '', $owner['password_hash'])) stop('Current password is wrong');
    if (strlen($new) < 8 || strlen($new) > 72) stop('Use 8 to 72 letters or numbers for the new password');
    $hash = password_hash($new, PASSWORD_BCRYPT);
    run('UPDATE owner SET password_hash=? WHERE id=1', [$hash]);
    session_regenerate_id(true);
    $_SESSION['owner'] = mark($hash);
}

/* ---------- Start ---------- */
$stored = []; $unused = []; $db = null;
try {
    $config = settings() ?? stop('The database settings are missing. Read SETUP-GUIDE.txt.', 503);
    try { [$db, $first] = open_database($config); }
    catch (PDOException $e) { error_log('Pryan: ' . $e->getMessage()); stop(database_problem($e), 503); }

    $a = is_string($_GET['a'] ?? null) ? $_GET['a'] : '';

    /* The client form. No login and no session: the private link is the key. */
    if ($a === 'form') { $l = openLink($_GET['link'] ?? ''); reply(['name' => $l['name'], 'phone' => $l['phone']]); }
    if ($a === 'sendForm' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $db->beginTransaction();
        sendForm();
        $db->commit();
        reply(['ok' => true]);
    }

    $https = ($_SERVER['HTTPS'] ?? 'off') !== 'off' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
    ini_set('session.gc_maxlifetime', (string) IDLE_SECONDS);
    session_name('pryan');
    session_start(['use_strict_mode' => 1, 'cookie_httponly' => 1, 'cookie_samesite' => 'Strict', 'cookie_secure' => $https ? 1 : 0]);
    $_SESSION['token'] ??= bin2hex(random_bytes(32));
    $owner = null;
    if (isset($_SESSION['owner'])) {
        $o = $first;
        if ( hash_equals(mark($o['password_hash']), $_SESSION['owner']) && time() - $_SESSION['seen'] < IDLE_SECONDS) { $owner = $o; if ($a !== 'news') $_SESSION['seen'] = time(); }
        else unset($_SESSION['owner']);
    }
    $me = fn(bool $in, ?array $o) => ['loggedIn' => $in, 'token' => $_SESSION['token'], 'owner' => $in ? $o['name'] : ''] + ($in ? records() : []);

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        /* Statuses of the earlier version */
        if ($a === 'me' && $owner) run("UPDATE workers SET status='Available' WHERE status IN ('Leave', 'Not Available')");
        if ($a === 'me') reply($me((bool) $owner, $owner));
        if (!$owner) stop('Please log in', 401);
        session_write_close();
        if ($a === 'file') sendFile();
        if ($a === 'news') reply(records()); /* asked every minute, so it does not keep the login open */
        stop('Not found', 404);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') stop('Not found', 404);
    if (!$_POST && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 1024) stop('The files are too big. Use smaller files.', 413);
    if (!hash_equals($_SESSION['token'], $_SERVER['HTTP_X_PRYAN_TOKEN'] ?? '')) stop('Page is old. Refresh and try again.', 419);

    if ($a === 'login') { login(); reply($me(true, row('SELECT * FROM owner WHERE id=1'))); }
    if ($a === 'logout') { $_SESSION = ['token' => bin2hex(random_bytes(32))]; session_regenerate_id(true); reply($me(false, null)); }
    if (!$owner) stop('Please log in', 401);
    if ($a === 'password') { password($owner); reply(['ok' => true]); }

    $actions = [
        'worker' => saveWorker(...), 'client' => saveClient(...), 'supply' => supply(...), 'end' => endSupply(...), 'need' => setNeed(...),
        'link' => newLink(...), 'removeLink' => removeLink(...), 'commonLink' => commonLink(...),
        'removeWorker' => fn() => removeRecord('workers', 'W'), 'removeClient' => fn() => removeRecord('clients', 'C'),
    ];
    $do = $actions[$a] ?? stop('Not found', 404);
    $db->beginTransaction();
    $id = $do();
    $db->commit();
    $stored = [];
    removeFiles($unused);
    reply(['id' => $id] + records());
} catch (Throwable $e) {
    if ($db && $db->inTransaction()) $db->rollBack();
    removeFiles($stored);
    if ($e instanceof Problem) reply(['error' => $e->getMessage()], $e->getCode());
    error_log('Pryan: ' . $e);
    reply(['error' => 'Something went wrong on the server. Please try again.'], 500);
}
