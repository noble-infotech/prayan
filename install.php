<?php
/* =====================================================
   FIRST SETUP. Open this page once after uploading.
   It needs the database password, and it locks itself
   when private/config.php is made.
   Forgot the login password? Delete private/config.php and
   open this page again. Workers and clients stay safe.
   ===================================================== */
declare(strict_types=1);
require __DIR__ . '/api/lib.php';
header('Cache-Control: no-store');
header('X-Frame-Options: DENY');
$h = fn($v) => htmlspecialchars((string) $v, ENT_QUOTES);
$v = fn(string $k, string $d = '') => is_string($_POST[$k] ?? null) ? trim($_POST[$k]) : $d;
$locked = is_file(CONFIG_FILE); $done = false; $error = '';
$https = ($_SERVER['HTTPS'] ?? 'off') !== 'off' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
if (!$locked && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $c = ['host' => $v('host'), 'name' => $v('name'), 'user' => $v('user'), 'pass' => (string) ($_POST['pass'] ?? ''), 'phone' => ''];
    $pass = (string) ($_POST['ownerPass'] ?? '');
    if (!preg_match('/^[\w.\-:]+$/', $c['host']) || !preg_match('/^[\w$\-]+$/', $c['name']) || $c['user'] === '') $error = 'Fill in the database details.';
    elseif ($v('username') === '' || mb_strlen($v('username')) > 50) $error = 'Enter the username.';
    elseif (strlen($pass) < 8 || strlen($pass) > 72) $error = 'Use 8 to 72 letters or numbers for the login password.';
    elseif ($pass !== ($_POST['ownerPass2'] ?? '')) $error = 'Both login passwords must be the same.';
    elseif (!is_dir(UPLOAD_DIR) && !@mkdir(UPLOAD_DIR, 0750, true) || !is_writable(PRIVATE_DIR) || !is_writable(UPLOAD_DIR)) $error = 'The "private" folder cannot be written. Set its permission to 755 in File Manager.';
    else try {
        $db = connect($c);
        create_tables($db);
        $db->prepare('REPLACE INTO owner (id, username, name, password_hash) VALUES (1,?,?,?)')->execute([$v('username'), 'Prayan', password_hash($pass, PASSWORD_BCRYPT)]);
        $done = file_put_contents(CONFIG_FILE, "<?php\nreturn " . var_export($c, true) . ";\n", LOCK_EX) !== false;
        @chmod(CONFIG_FILE, 0600);
        if (!$done) $error = 'The settings file could not be saved in the "private" folder.';
    } catch (PDOException $e) {
        error_log('Prayan setup: ' . $e->getMessage());
        $error = 'Could not connect to the database. Check the database name, username and password.';
    }
}
$input = fn($k, $label, $d = '', $type = 'text', $hint = '') => '<label>' . $label . '<input name="' . $k . '" type="' . $type . '" autocomplete="' . ($type === 'password' ? 'new-password' : 'off') . '" required value="' . ($type === 'password' ? '' : $h($v($k, $d))) . '">' . ($hint ? "<small>$hint</small>" : '') . '</label>';
?><!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Setup | Prayan Home Care</title>
<style>
*{box-sizing:border-box;margin:0}body{font:15px/1.5 Inter,"Segoe UI",Roboto,Arial,sans-serif;color:#0a1f44;background:#f7f8fa;padding:32px 16px}
main{max-width:520px;margin:auto;background:#fff;border:1px solid #eaecf0;border-radius:12px;padding:28px}h1{font-size:24px;font-weight:600}h2{font-size:16px;font-weight:600;margin:28px 0 4px}
p{color:#667085;margin-top:6px}label{display:block;margin-top:14px;font-weight:500}input{display:block;width:100%;min-height:44px;margin-top:4px;padding:8px 12px;font:inherit;font-size:16px;color:inherit;border:1px solid #d0d5dd;border-radius:8px}
small{color:#667085;font-weight:400}button,.go{display:inline-block;margin-top:26px;min-height:46px;padding:11px 24px;border:0;border-radius:8px;background:#0a1f44;color:#fff;font:inherit;font-weight:600;text-decoration:none;cursor:pointer}
.bad{margin-top:18px;padding:12px 14px;border-radius:8px;background:#fef3f2;color:#b42318}:focus-visible{outline:3px solid #d4af37;outline-offset:2px}
</style></head><body><main>
<?php if ($done): ?><h1>Setup is finished</h1><p>You can now log in with the username and password you chose.</p><a class="go" href="./#/login">Open Owner Login</a>
<?php elseif ($locked): ?><h1>Setup is already done</h1><p>This page is locked.</p><a class="go" href="./#/login">Open Owner Login</a>
<?php else: ?><h1>Prayan Home Care setup</h1><p>Fill this one time. First create a MySQL database in your hosting panel.</p>
<?php if (!$https): ?><p class="bad">This page is not using https. Turn on the free SSL certificate in your hosting panel first, then open this page again with https://</p><?php endif ?>
<?php if ($error): ?><p class="bad" role="alert"><?= $h($error) ?></p><?php endif ?>
<form method="post"><h2>Database</h2>
<?= $input('name', 'Database name'), $input('user', 'Database username'), $input('pass', 'Database password', '', 'password'), $input('host', 'Database host', 'localhost', 'text', 'Usually localhost') ?>
<h2>Owner login</h2>
<?= $input('username', 'Username'), $input('ownerPass', 'Password', '', 'password', '8 letters or more'), $input('ownerPass2', 'Password again', '', 'password') ?>
<button>Finish setup</button></form><?php endif ?>
</main></body></html>
