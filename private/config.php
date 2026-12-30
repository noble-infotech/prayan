<?php
return [
    'host' => getenv('MYSQLHOST') ?: 'localhost',
    'port' => getenv('MYSQLPORT') ?: '3306',
    'name' => getenv('MYSQLDATABASE') ?: 'prayan_db',
    'user' => getenv('MYSQLUSER') ?: 'root',
    'pass' => getenv('MYSQLPASSWORD') ?: '',

    'username' => 'prayan',
    'password' => 'Prayan@2026',
];