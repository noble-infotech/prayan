<?php
/* Database connection, tables and the first login */
declare(strict_types=1);

const PRIVATE_DIR = __DIR__ . '/../private';
const CONFIG_FILE = PRIVATE_DIR . '/config.php';
const UPLOAD_DIR  = PRIVATE_DIR . '/uploads';
const SAMPLE_PASSWORDS = ['pryan123', 'prayan123']; /* never allowed on the internet */
const OLD_SPELLING = 'prayan'; /* corrected to pryan in the saved owner, and still accepted as username */

class Problem extends Exception {}

ini_set('display_errors', '0');
date_default_timezone_set('Asia/Kolkata');

/* Settings: private/config.php on a computer or Hostinger, or the variables of the hosting service (Railway) */
function settings(): ?array
{
    if (is_file(CONFIG_FILE)) return require CONFIG_FILE;
    $v = fn(string $k, string $d = '') => getenv($k) ?: $d;
    if ($v('MYSQLHOST') === '') return null;
    return ['host' => $v('MYSQLHOST') . ':' . $v('MYSQLPORT', '3306'), 'name' => $v('MYSQLDATABASE'), 'user' => $v('MYSQLUSER'), 'pass' => $v('MYSQLPASSWORD'),
        'username' => $v('OWNER_USERNAME'), 'password' => $v('OWNER_PASSWORD')];
}

function connect(array $c): PDO
{
    [$host, $port] = explode(':', $c['host'], 2) + [1 => '3306'];
    return new PDO("mysql:host=$host;port=$port;" . ($c['name'] === '' ? '' : "dbname={$c['name']};") . "charset=utf8mb4", $c['user'], $c['pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
        PDO::ATTR_TIMEOUT => 8,
    ]);
}

/* True only when the browser is on this same computer (XAMPP) */
function is_local(): bool
{
    return in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true)
        && preg_match('/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/', $_SERVER['HTTP_HOST'] ?? '');
}

/* Connects, and at the first start makes the tables and the owner login. Returns the owner. */
function open_database(array $c): array
{
    try {
        $db = connect($c);
    } catch (PDOException $e) {
        /* XAMPP: make the database when it is missing */
        if ($e->getCode() !== 1049 || !is_local() || !preg_match('/^\w+$/', $c['name'])) throw $e;
        connect(['name' => ''] + $c)->exec("CREATE DATABASE `{$c['name']}` CHARACTER SET utf8mb4");
        $db = connect($c);
    }
    try {
        $db->query('SELECT common FROM client_links LIMIT 1')->fetchAll(); /* the newest table */
    } catch (PDOException $e) {
        if (!in_array($e->getCode(), ['42S02', '42S22'], true)) throw $e;
        create_tables($db);
    }
    $owner = $db->query('SELECT * FROM owner WHERE id=1')->fetch();
    if (!$owner) {
        $user = trim($c['username'] ?? ''); $pass = $c['password'] ?? '';
        if ($user === '' || strlen($pass) < 8 || strlen($pass) > 72) throw new Problem('Write the first username, and a password with 8 or more letters, in private/config.php (or in OWNER_USERNAME and OWNER_PASSWORD on Railway).', 503);
        if (in_array($pass, SAMPLE_PASSWORDS, true) && !is_local()) throw new Problem('Open private/config.php and change the first password. The sample password is not allowed on the internet.', 503);
        $db->prepare('INSERT IGNORE INTO owner (id, username, name, password_hash) VALUES (1,?,?,?)')->execute([$user, 'Pryan', password_hash($pass, PASSWORD_BCRYPT)]);
        $owner = $db->query('SELECT * FROM owner WHERE id=1')->fetch();
    }
    /* Corrects the old spelling saved by earlier versions */
    foreach (['name' => 'Pryan', 'username' => 'pryan'] as $column => $right) {
        if (strtolower($owner[$column]) !== OLD_SPELLING) continue;
        $db->prepare("UPDATE owner SET $column=? WHERE id=1")->execute([$right]);
        $owner[$column] = $right;
    }
    return [$db, $owner];
}

/* Says in simple words why the database does not open */
function database_problem(PDOException $e): string
{
    $m = $e->getMessage();
    return match (true) {
        str_contains($m, 'could not find driver') => 'PHP cannot use MySQL. Start the application with the PHP that is inside XAMPP.',
        str_contains($m, '[1045]'), str_contains($m, '[1044]'), str_contains($m, '[1698]') => 'The database username or password is wrong. Check private/config.php.',
        str_contains($m, '[1049]') => 'The database name is wrong. Check private/config.php.',
        str_contains($m, '[2002]') => 'MySQL is not running. Start MySQL and try again.',
        default => 'The database could not be opened. Check private/config.php.',
    };
}

function create_tables(PDO $db): void
{
    $end = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    $db->exec("CREATE TABLE IF NOT EXISTS owner (
        id TINYINT UNSIGNED PRIMARY KEY, username VARCHAR(50) NOT NULL, name VARCHAR(80) NOT NULL, password_hash VARCHAR(255) NOT NULL) $end");
    $db->exec("CREATE TABLE IF NOT EXISTS login_tries (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, ip VARCHAR(45) NOT NULL, tried_at DATETIME NOT NULL, KEY ip_time (ip, tried_at)) $end");
    $db->exec("CREATE TABLE IF NOT EXISTS workers (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL, phone CHAR(10) NOT NULL, whatsapp CHAR(10) NOT NULL, age TINYINT UNSIGNED NULL,
        gender VARCHAR(10) NOT NULL, address VARCHAR(500) NOT NULL DEFAULT '', place VARCHAR(100) NOT NULL DEFAULT '',
        qualification VARCHAR(150) NOT NULL DEFAULT '', experience VARCHAR(100) NOT NULL DEFAULT '',
        work_type VARCHAR(40) NOT NULL, work_time VARCHAR(40) NOT NULL, salary INT UNSIGNED NULL, status VARCHAR(20) NOT NULL,
        photo VARCHAR(40) NOT NULL DEFAULT '', aadhaar_front VARCHAR(40) NOT NULL DEFAULT '',
        aadhaar_back VARCHAR(40) NOT NULL DEFAULT '', voice VARCHAR(40) NOT NULL DEFAULT '',
        added DATE NOT NULL, deleted TINYINT NOT NULL DEFAULT 0) $end");
    $db->exec("CREATE TABLE IF NOT EXISTS clients (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL, phone CHAR(10) NOT NULL, whatsapp CHAR(10) NOT NULL,
        address VARCHAR(500) NOT NULL DEFAULT '', place VARCHAR(100) NOT NULL DEFAULT '', service VARCHAR(40) NOT NULL,
        gender VARCHAR(10) NOT NULL, work_time VARCHAR(40) NOT NULL, salary INT UNSIGNED NULL, start_date DATE NULL,
        notes VARCHAR(1000) NOT NULL DEFAULT '', status VARCHAR(20) NOT NULL,
        enquiry_date DATE NOT NULL, deleted TINYINT NOT NULL DEFAULT 0) $end");
    $db->exec("CREATE TABLE IF NOT EXISTS supplies (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, client_id INT UNSIGNED NOT NULL, worker_id INT UNSIGNED NOT NULL,
        supply_date DATE NOT NULL, end_date DATE NULL, salary INT UNSIGNED NOT NULL, work_time VARCHAR(40) NOT NULL,
        status VARCHAR(20) NOT NULL, reason VARCHAR(60) NOT NULL DEFAULT '',
        replace_state VARCHAR(10) NOT NULL DEFAULT '', replaced_by INT UNSIGNED NULL,
        FOREIGN KEY (client_id) REFERENCES clients(id), FOREIGN KEY (worker_id) REFERENCES workers(id)) $end");
    /* One private form link for each client. client_id is filled when the client sends the form. */
    $db->exec("CREATE TABLE IF NOT EXISTS client_links (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, token CHAR(32) NOT NULL UNIQUE, name VARCHAR(100) NOT NULL, phone CHAR(10) NOT NULL DEFAULT '',
        created DATE NOT NULL, client_id INT UNSIGNED NULL, common TINYINT NOT NULL DEFAULT 0) $end");
    /* Adds the column to a table made by the first version of client links */
    if (!$db->query("SHOW COLUMNS FROM client_links LIKE 'common'")->fetch()) $db->exec('ALTER TABLE client_links ADD common TINYINT NOT NULL DEFAULT 0');
}
