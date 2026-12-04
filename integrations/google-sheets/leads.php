<?php

declare(strict_types=1);

ini_set('display_errors', '0');

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SHEETS_URL = 'https://sheets.googleapis.com/v4/spreadsheets/1hY6J5zDgdWMFIZRV01RCSIkE48k_GfD5jXpEajaRkFw/values/';
const WEBSITE_ORIGINS = ['https://lightsupply.kz', 'https://www.lightsupply.kz'];

function reply(int $status): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode(['ok' => $status === 200]);
}

function leadField(string $name, int $limit): string
{
    $value = $_POST[$name] ?? '';
    if (!is_string($value)) {
        return '';
    }

    $trimmed = trim($value);
    return mb_check_encoding($trimmed, 'UTF-8') && mb_strlen($trimmed, 'UTF-8') <= $limit ? $trimmed : '';
}

function base64Url(string $value): string
{
    return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
}

function googleRequest(string $url, array $headers, ?string $body = null): array
{
    $request = curl_init($url);
    $options = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT_MS => 1500,
        CURLOPT_TIMEOUT_MS => 3500,
        CURLOPT_HTTPHEADER => $headers,
    ];
    if ($body !== null) {
        $options[CURLOPT_POST] = true;
        $options[CURLOPT_POSTFIELDS] = $body;
    }
    curl_setopt_array($request, $options);
    $result = curl_exec($request);
    $status = curl_getinfo($request, CURLINFO_HTTP_CODE);
    curl_close($request);
    if ($result === false || $status < 200 || $status >= 300) {
        throw new RuntimeException('Google API response: HTTP ' . $status);
    }
    return json_decode($result, true, 512, JSON_THROW_ON_ERROR);
}

function sheetsToken(array $account): string
{
    $now = time();
    $header = ['alg' => 'RS256', 'typ' => 'JWT'];
    $claims = [
        'iss' => $account['client_email'],
        'scope' => 'https://www.googleapis.com/auth/spreadsheets',
        'aud' => TOKEN_URL,
        'iat' => $now,
        'exp' => $now + 900,
    ];
    $unsigned = base64Url(json_encode($header, JSON_THROW_ON_ERROR)) . '.' .
        base64Url(json_encode($claims, JSON_THROW_ON_ERROR));
    if (!openssl_sign($unsigned, $signature, $account['private_key'], OPENSSL_ALGO_SHA256)) {
        throw new RuntimeException('Service account signing failed');
    }
    $token = googleRequest(TOKEN_URL, ['Content-Type: application/x-www-form-urlencoded'], http_build_query([
        'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        'assertion' => $unsigned . '.' . base64Url($signature),
    ]))['access_token'] ?? '';
    if (!is_string($token) || $token === '') {
        throw new RuntimeException('Google OAuth returned no access token');
    }
    return $token;
}

function recordLead(string $privateDirectory, string $submissionId, array $fields): void
{
    $keyPath = $privateDirectory . '/lightsupply-google-sheets.json';
    if (!is_readable($keyPath)) {
        throw new RuntimeException('Service account key is missing');
    }
    $account = json_decode(file_get_contents($keyPath), true, 512, JSON_THROW_ON_ERROR);
    if (empty($account['client_email']) || empty($account['private_key'])) {
        throw new RuntimeException('Invalid service account key');
    }

    $lock = fopen($privateDirectory . '/lightsupply-leads.lock', 'c');
    if (!$lock) {
        throw new RuntimeException('Cannot open submission lock');
    }
    try {
        if (!flock($lock, LOCK_EX | LOCK_NB)) {
            throw new RuntimeException('Another lead is being saved');
        }

        $headers = ['Authorization: Bearer ' . sheetsToken($account)];
        $idRange = SHEETS_URL . rawurlencode("'Лист1'!D2:D");
        $existing = googleRequest($idRange, $headers)['values'] ?? [];
        if (in_array($submissionId, array_column($existing, 0), true)) {
            return;
        }

        $now = new DateTimeImmutable('now', new DateTimeZone('Asia/Atyrau'));
        // Google Sheets stores a local date/time as days since 1899-12-30.
        $date = 25569 + ($now->getTimestamp() + $now->getOffset()) / 86400;
        [$name, $object, $company, $email] = $fields;
        $append = SHEETS_URL . rawurlencode("'Лист1'!A1:F") . ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS';
        $headers[] = 'Content-Type: application/json';
        $result = googleRequest($append, $headers, json_encode([
            'values' => [[$date, $name, $object, $submissionId, $company, $email]],
        ], JSON_THROW_ON_ERROR));
        if (($result['updates']['updatedRows'] ?? 0) !== 1) {
            throw new RuntimeException('Google Sheets did not confirm exactly one row');
        }
    } finally {
        fclose($lock);
    }
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    reply(405);
    return;
}
if (!in_array($_SERVER['HTTP_ORIGIN'] ?? '', WEBSITE_ORIGINS, true)) {
    reply(403);
    return;
}

if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 8192) {
    reply(413);
    return;
}

$submissionId = leadField('submissionId', 36);
$name = leadField('name', 80);
$object = leadField('object', 500);
$company = leadField('company', 120);
$email = leadField('email', 254);
if (!preg_match('/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/iD', $submissionId) ||
    $name === '' || $object === '' || $company === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    reply(400);
    return;
}

try {
    recordLead(dirname(__DIR__, 2) . '/private', $submissionId, [$name, $object, $company, $email]);
    reply(200);
} catch (Throwable $error) {
    error_log('Light Supply lead: ' . $error->getMessage());
    reply(503);
}
