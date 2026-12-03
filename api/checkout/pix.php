<?php
header('Content-Type: application/json; charset=utf-8');

$CODEFY_BASE_URL = 'https://usecodefy.com/api/v1/gateway';
$CODEFY_PUBLIC_KEY = getenv('CODEFY_PUBLIC_KEY') ?: 'cfy_pk_67837c2330f6a9b7638e835ea9';
$CODEFY_SECRET_KEY = getenv('CODEFY_SECRET_KEY') ?: 'cfy_sk_d2a6f3f7af90f197aa0255e2fa02db1f011314';

// Carrega .env se existir na raiz
$envFile = __DIR__ . '/../../.env';
if (file_exists($envFile)) {
    $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || strpos($trimmed, '#') === 0) continue;
        $parts = explode('=', $trimmed, 2);
        if (count($parts) === 2) {
            $k = trim($parts[0]);
            $val = trim(trim($parts[1]), "\"'");
            if ($k === 'CODEFY_PUBLIC_KEY' && $val !== '') $CODEFY_PUBLIC_KEY = $val;
            if ($k === 'CODEFY_SECRET_KEY' && $val !== '') $CODEFY_SECRET_KEY = $val;
        }
    }
}

$CATALOG = [
    'biemme-sprint-pink-12v' => [
        'name' => 'Moto Elétrica Infantil Biemme Sprint Turbo 12V Capacete Pink',
        'unitPriceCents' => 17910,
    ],
    'harley-tracker-rosa-6v' => [
        'name' => 'Mini Moto Elétrica Infantil Zippy Toys Harley Tracker 6V Rosa',
        'unitPriceCents' => 10710,
    ],
    'adventure-nierle-rosa-12v' => [
        'name' => 'Moto Elétrica Bandeirante Adventure Nierle R1600GS 12V Rosa',
        'unitPriceCents' => 20610,
    ],
    'biemme-spider-12v' => [
        'name' => 'Moto Elétrica Biemme Sprint Turbo Power 12V Spider com Capacete',
        'unitPriceCents' => 19710,
    ],
    'bmw-hp4-azul-6v' => [
        'name' => 'Moto Elétrica Infantil Zippy Toys BMW HP4 Racer Sport 6V Azul',
        'unitPriceCents' => 13410,
    ],
    'xplast-motocross-6v' => [
        'name' => 'Moto Elétrica Infantil Xplast Motocross 6V Vermelha',
        'unitPriceCents' => 15210,
    ],
];

function sendJson($statusCode, $payload) {
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function onlyDigits($str) {
    return preg_replace('/\D/', '', (string)($str ?? ''));
}

function extractPixFields($tx) {
    return [
        'copyPaste' => $tx['pix_code'] ?? ($tx['qr_code'] ?? ($tx['qrcode'] ?? ($tx['copy_paste'] ?? ($tx['emv'] ?? '')))),
        'qrCodeImage' => $tx['qr_code_url'] ?? ($tx['qrcode_url'] ?? ($tx['qr_code_base64'] ?? '')),
        'expiresAt' => $tx['expires_at'] ?? null,
    ];
}

function codefyRequest($method, $url, $pk, $sk, $body = null) {
    $ch = curl_init($url);
    $headers = [
        'x-public-key: ' . $pk,
        'x-secret-key: ' . $sk,
        'Accept: application/json',
    ];
    if ($body !== null) {
        $headers[] = 'Content-Type: application/json';
    }
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_TIMEOUT => 30,
    ]);
    if ($body !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
    }
    $raw = curl_exec($ch);
    $err = curl_error($ch);
    $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    return [$status, $raw, $err];
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'POST') {
    $rawInput = file_get_contents('php://input');
    $body = json_decode($rawInput ?: '{}', true);
    if (!is_array($body)) {
        sendJson(400, ['success' => false, 'message' => 'JSON inválido.']);
    }

    $customer = $body['customer'] ?? [];
    $address = $body['address'] ?? [];
    $items = $body['items'] ?? [];

    if (!is_array($items) || count($items) === 0) {
        sendJson(400, ['success' => false, 'message' => 'Carrinho vazio.']);
    }

    $totalCents = 0;
    $descriptions = [];
    foreach ($items as $item) {
        $id = $item['id'] ?? '';
        $qty = intval($item['qty'] ?? 0);
        if (!isset($CATALOG[$id]) || $qty < 1) {
            sendJson(400, ['success' => false, 'message' => 'Item inválido no pedido.']);
        }
        $product = $CATALOG[$id];
        $totalCents += $product['unitPriceCents'] * $qty;
        $descriptions[] = $qty . 'x ' . $product['name'];
    }

    $cpf = onlyDigits($customer['tax_id'] ?? '');
    $phone = onlyDigits($customer['phone'] ?? '');
    $zipCode = onlyDigits($address['zip_code'] ?? '');
    $state = strtoupper(trim((string)($address['state'] ?? '')));

    if (empty($customer['name']) || empty($customer['email']) || strlen($cpf) < 11) {
        sendJson(400, ['success' => false, 'message' => 'Preencha nome, e-mail e CPF/CNPJ válidos.']);
    }

    if (
        empty($address['street']) ||
        empty($address['number']) ||
        empty($address['neighborhood']) ||
        empty($address['city']) ||
        strlen($state) !== 2 ||
        strlen($zipCode) < 8
    ) {
        sendJson(400, ['success' => false, 'message' => 'Preencha todos os campos obrigatórios do endereço.']);
    }

    $txPayload = [
        'amount' => round($totalCents / 100, 2),
        'description' => substr(implode(', ', $descriptions), 0, 200),
        'customer' => [
            'name' => trim((string)$customer['name']),
            'cpf' => $cpf,
            'email' => trim((string)$customer['email']),
            'phone' => $phone !== '' ? $phone : '11999999999',
            'address' => [
                'street' => trim((string)$address['street']),
                'number' => trim((string)$address['number']),
                'complement' => !empty($address['complement']) ? trim((string)$address['complement']) : '',
                'neighborhood' => trim((string)$address['neighborhood']),
                'city' => trim((string)$address['city']),
                'state' => $state,
                'zip' => $zipCode,
            ],
        ],
    ];

    list($status, $raw, $err) = codefyRequest('POST', $CODEFY_BASE_URL . '/pix/receive', $CODEFY_PUBLIC_KEY, $CODEFY_SECRET_KEY, $txPayload);
    if ($err) {
        sendJson(502, [
            'success' => false,
            'message' => 'Falha de comunicação com a API da CodeFy.',
            'error' => $err,
        ]);
    }

    $data = json_decode($raw ?: '{}', true);
    if (!is_array($data)) $data = [];

    if ($status < 200 || $status >= 300 || (isset($data['success']) && $data['success'] === false)) {
        $fallbackMsg = $status >= 500
            ? "Servidor da CodeFy temporariamente indisponível (HTTP $status). Tente novamente em alguns minutos."
            : 'Erro ao criar cobrança Pix na CodeFy.';
        sendJson($status ?: 502, [
            'success' => false,
            'message' => $data['error'] ?? ($data['message'] ?? ($data['detail'] ?? $fallbackMsg)),
            'error' => $data['error'] ?? 'CODEFY_ERROR',
            'details' => $data,
        ]);
    }

    $tx = $data['transaction'] ?? ($data['data'] ?? $data);
    sendJson(200, [
        'success' => true,
        'charge' => [
            'id' => $tx['id'] ?? null,
            'status' => strtolower((string)($tx['status'] ?? 'pending')),
            'amount' => $tx['amount'] ?? round($totalCents / 100, 2),
            'pix' => extractPixFields($tx),
        ],
    ]);
}

if ($method === 'GET') {
    $chargeId = trim((string)($_GET['id'] ?? ''));
    if ($chargeId === '' && !empty($_SERVER['REQUEST_URI'])) {
        if (preg_match('#/api/checkout/pix/([^/?\#]+)#', $_SERVER['REQUEST_URI'], $m)) {
            $chargeId = urldecode($m[1]);
        }
    }
    if ($chargeId === '') {
        sendJson(400, ['success' => false, 'message' => 'ID da cobrança ausente.']);
    }

    list($status, $raw, $err) = codefyRequest('GET', $CODEFY_BASE_URL . '/transactions/' . rawurlencode($chargeId), $CODEFY_PUBLIC_KEY, $CODEFY_SECRET_KEY);
    if ($err) {
        sendJson(502, [
            'success' => false,
            'message' => 'Erro ao consultar status do Pix.',
            'error' => $err,
        ]);
    }

    $data = json_decode($raw ?: '{}', true);
    if (!is_array($data)) $data = [];
    if ($status < 200 || $status >= 300 || (isset($data['success']) && $data['success'] === false)) {
        sendJson($status ?: 502, [
            'success' => false,
            'message' => $data['error'] ?? ($data['message'] ?? 'Erro ao consultar cobrança.'),
        ]);
    }

    $tx = $data['transaction'] ?? ($data['data'] ?? $data);
    sendJson(200, [
        'success' => true,
        'charge' => [
            'id' => $tx['id'] ?? $chargeId,
            'status' => strtolower((string)($tx['status'] ?? '')),
            'amount' => $tx['amount'] ?? null,
        ],
    ]);
}

sendJson(405, ['success' => false, 'message' => 'Método não permitido.']);
