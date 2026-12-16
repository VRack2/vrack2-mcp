> Часть экосистемы VRack2. Основной репозиторий: [VRack2](https://github.com/VRack2/vrack2)

# vrack2-mcp

MCP-устройство для платформы VRack2. Предоставляет **весь** command API платформы
(управление сервисами, устройствами, журналом, метриками, интроспекцию устройств,
API-ключи) как инструменты **Model Context Protocol** для внешних клиентов —
IDE (Cursor, Claude Desktop, Cline) и LLM-агентов.

Вместо жёстко заданных тулов под каждую команду устройство предоставляет
**три универсальных инструмента**:

- `commands_list` — каталог доступных команд,
- `command_info` — карточка команды (параметры, форма return),
- `command_execute` — прямое выполнение любой команды по имени и параметрам.

Агент открывает API платформы **во время выполнения**: новая команда платформы
появляется в каталоге автоматически, без пересборки и перезапуска MCP-устройства.

Устройство работает **внутри процесса платформы** и выполняет все команды через
`Master` — то есть наследует валидацию параметров и модель уровней доступа
платформы. MCP-клиент видит ровно тот же API, что и другие устройства
(Guard, WorkersManager и т.д.).

## Перед установкой

Этот вендор — не единственный способ связаться с VRack2 по MCP. Встроенный MCP-сервер есть в [VRack2 Manager](https://github.com/VRack2/vrack2-manager). Шаги ниже нужны, когда MCP-доступ требуется без Manager. Например на серверной установке, в CI или для внешнего LLM-агента.

## Установка

1. **Положить вендор в платформу.** Скопировать каталог `vrack2-mcp/` в каталог
   `devices/` дистрибутива VRack2 (рядом с `vrack2`, `vrack2-basic`, …). Платформа
   сама обнаруживает новый вендор по наличию каталога — регистрировать его где-либо
   ещё не нужно (реестр устройств — `list.json` внутри вендора, уже включён).

2. **Установить зависимости и собрать** (не требуется, если дистрибутив уже
   содержит собранные `devices/*.js`):

   ```bash
   cd devices/vrack2-mcp
   npm install        # @modelcontextprotocol/sdk, express, zod
   npx tsc            # src/*.ts -> devices/*.js (tsconfig: outDir ./devices)
   ```

3. **Заявить устройство в конфиг-override платформы** `devices/vrack2/vrack2.conf.json`
   — см. «Подключение в VRack2» ниже.

4. **Опции (по желанию)** — в `devices/vrack2/vrack2.conf.json`, см. таблицу опций ниже.

5. **Перезапустить платформу.** При успешном старте в журнале/Manager появится
   событие `Mcp: started { port: 4046 }` (см. `serviceLog {service: "vrack2"}`).

6. **Подключить MCP-клиента** — см. «Подключение MCP-клиента» ниже.

## Подключение в VRack2

Устройство `vrack2-mcp.Mcp` заявляется в конфиг-override платформы
(`devices/vrack2/vrack2.conf.json`). Override умеет и добавлять новые устройства,
и переопределять уже объявленные в базовом конфиге.

Одного объявления `Mcp` мало: связь `Mcp.command -> Master.command3` требует,
чтобы у `Master` было столько `commandPorts`, сколько у него потребителей.
В базовом конфиге их два (`command1` — Guard, `command2` — WorkersManager),
поэтому в override вместе с `Mcp` переопределяется `Master`:

```json
{
    "devices": [
        {
            "id": "Master",
            "type": "vrack2.Master",
            "options": { "commandPorts": 3 }
        },
        {
            "id": "Mcp",
            "type": "vrack2-mcp.Mcp",
            "options": { },
            "connections": [
                "Mcp.command -> Master.command3"
            ]
        }
    ]
}
```

Опции (в `vrack2.conf.json`, все имеют значения по умолчанию):

| Опция   | По умолчанию | Описание                                          |
|---------|--------------|---------------------------------------------------|
| `port`  | `4046`       | TCP-порт HTTP-эндпоинта `/mcp`                    |
| `host`  | `""` (все)   | Интерфейс привязки                                |
| `token` | `""`         | Bearer-токен защиты (пусто — без защиты)          |

## Подключение MCP-клиента

Транспорт: **Streamable HTTP**, stateless-режим (без сессий).

```json
{
    "mcpServers": {
        "vrack2": {
            "url": "http://127.0.0.1:4046/mcp"
        }
    }
}
```

При включённом токене — заголовок `Authorization: Bearer <token>`.

## Инструменты

| Инструмент      | Параметры                          | Действие |
|-----------------|------------------------------------|----------|
| `commands_list` | —                                  | Компактная таблица всех доступных команд: команды Master платформы + `serviceCommandsList` / `serviceCommandInfo` (список субмастер-команд запущенного сервиса). Формат `{count, captions: [name, description, level], rows}` |
| `command_info`  | `name` (имя команды)               | Полная компактная карточка одной команды: описание, уровень, owner, параметры (`name`, `type`, `required`, `description`, `example`) и форма возвращаемого значения (поля объекта или элемент массива, рекурсивно: type + description). Имена команд — из `commands_list` (включая `serviceCommandsList`) |
| `command_execute` | `name` (имя команды), `data` (object, опц., `{}` если параметров нет) | Прямое выполнение любой команды. Команды с параметром `service` (субмастер-команды) автоматически маршрутизируются в воркер запущенного сервиса. Валидация параметров и уровень доступа проверяются Master платформы |

> Внутренние команды (`apiKeyAuth`, `apiPrivateAuth`, `channelJoin`,
> `channelLeave`, `structureUpdate` и мета-команда `commandsList`) скрыты
> из каталога и отклоняются при выполнении через MCP.

### Типовой workflow агента

1. `commands_list` — какие команды есть.
2. `command_info {name}` — карточка команды (параметры и return).
3. Для субмастер-команд сервиса сначала получить каталог команд сервиса
   (компактная таблица `[name, description, level]`):
   `command_execute {name: "serviceCommandsList", data: {service: "smart-light"}}`.
   Полная карточка одной команды (description, параметры, return):
   `command_execute {name: "serviceCommandInfo", data: {service, command}}`.
4. `command_execute {name, data}` — выполнение.

Параметры каждой команды — в её карточке (`command_info` или результат `serviceCommandsList`).

## Тест

```bash
# при запущенной платформе
cd devices/vrack2-mcp
node test/e2e.mjs            # полный E2E: tools/list → commands_list → command_info → serviceStart → serviceLog → negative
node test/e2e-status.mjs     # lifecycle устройства сервиса через command_execute (device_status / device_stop / device_process)
```
