# 无标题

**自然语言查询 SAP OData 服务 MVP 实施计划**

## **一、技术栈**

| **技术** | **选型** | **理由** |
| --- | --- | --- |
| 后端语言 | Node.js / TypeScript | 生态成熟，异步处理能力强 |
| Web 框架 | Fastify | 高性能，内置类型支持，API 开发体验好 |
| LLM 服务 | Claude API (Anthropic) | 用户指定选择 |
| HTTP 客户端 | axios | 灵活，支持 Basic Auth |
| 配置管理 | dotenv + JSON | 环境变量 + 结构化配置文件 |
| 日志 | pino | 高性能日志库 |

## **二、项目目录结构**

`sap-nlq-odata/
├── src/
│   ├── config/
│   │   ├── index.ts                    # 配置入口
│   │   └── sap.config.ts               # SAP 配置类型定义
│   ├── core/
│   │   ├── sap/
│   │   │   ├── connector.ts             # SAP 连接器（Basic Auth）
│   │   │   └── service-catalog.ts       # 服务发现与元数据
│   │   ├── llm/
│   │   │   ├── client.ts                # Claude API 客户端
│   │   │   ├── prompts.ts               # 系统提示词
│   │   │   └── service-matcher.ts       # 服务匹配逻辑
│   │   └── odata/
│   │       ├── query-builder.ts         # OData 查询构建
│   │       └── executor.ts              # 查询执行器
│   ├── services/
│   │   ├── query-service.ts             # 查询业务服务
│   │   └── discovery-service.ts         # 服务发现业务
│   ├── api/
│   │   ├── routes.ts                    # API 路由
│   │   └── types.ts                     # API 类型定义
│   ├── models/
│   │   ├── service.ts                   # 服务数据模型
│   │   └── query.ts                     # 查询数据模型
│   ├── utils/
│   │   ├── logger.ts                    # 日志工具
│   │   └── cache.ts                     # 内存缓存
│   └── index.ts                         # 应用入口
├── config/
│   ├── sap.config.json                  # SAP 系统配置
│   └── services.cache.json              # 服务元数据缓存（运行时生成）
├── package.json
├── tsconfig.json
└── .env.example`

## **三、核心文件说明**

### **3.1 配置文件**

**config/sap.config.json**

json

`{
  "sap": {
    "baseUrl": "https://your-sap-system.com",
    "port": 44300,
    "odataCatalogPath": "/sap/opu/odata/iwfnd/catalogservice",
    "credentials": {
      "username": "${SAP_USERNAME}",
      "password": "${SAP_PASSWORD}"
    },
    "ssl": {
      "rejectUnauthorized": false
    }
  },
  "llm": {
    "model": "claude-3-5-sonnet-20241022",
    "maxTokens": 4096
  }
}
```

**.env**
```
ANTHROPIC_API_KEY=your_claude_api_key
SAP_USERNAME=your_sap_username
SAP_PASSWORD=your_sap_password
PORT=3000
```

### 3.2 核心模块

#### src/core/sap/connector.ts
- 实现 Basic Auth 认证
- 提供 axios 实例封装
- 处理 CSRF token

#### src/core/sap/service-catalog.ts
- 调用 `/sap/opu/odata/iwfnd/catalogservice/ServiceCollection`
- 获取可用 OData 服务列表
- 解析服务 `$metadata`

#### src/core/llm/client.ts
- 封装 Anthropic SDK
- 实现 message API 调用

#### src/core/llm/prompts.ts
- 定义系统提示词模板
- 服务匹配提示词
- 查询生成提示词

#### src/core/llm/service-matcher.ts
- 根据用户查询匹配服务
- 返回 Top 3 匹配结果及置信度

#### src/core/odata/query-builder.ts
- 构建 OData 查询 URL（$filter, $select, $orderby, $top, $expand）

#### src/core/odata/executor.ts
- 执行 OData 请求
- 处理响应和错误

#### src/services/query-service.ts
- 协调各模块完成完整查询流程

#### src/services/discovery-service.ts
- 提供服务发现 API

#### src/api/routes.ts
- `POST /api/query` - 自然语言查询入口
- `GET /api/services` - 获取所有可用服务
- `GET /api/services/:id/metadata` - 获取服务元数据
- `GET /api/health` - 健康检查

## 四、用户交互流程
```
1. 用户调用 POST /api/query，Body: { "query": "查询本月销售订单" }
   ↓
2. 系统从缓存或 SAP 获取可用服务列表
   ↓
3. 调用 Claude API，将服务列表和用户查询传入
   ↓
4. Claude 返回 Top 3 匹配的服务及其匹配理由
   ↓
5. API 返回: { "services": [...], "requiresConfirmation": true }
   ↓
6. 用户确认选择的服务，调用 POST /api/query/execute
   ↓
7. Claude 根据确认的服务生成 OData 查询参数
   ↓
8. 执行 OData 请求，返回结果`

## **五、实施步骤**

### **Phase 1: 项目初始化**

- [ ]  创建 package.json，安装依赖
- [ ]  配置 TypeScript
- [ ]  创建项目目录结构
- [ ]  配置 ESLint / Prettier

### **Phase 2: 配置与工具**

- [ ]  实现配置加载模块（config/index.ts）
- [ ]  实现 SAP 配置类型（config/sap.config.ts）
- [ ]  实现日志工具（utils/logger.ts）
- [ ]  实现内存缓存（utils/cache.ts）

### **Phase 3: SAP 连接**

- [ ]  实现 SAP 连接器（core/sap/connector.ts）
- [ ]  实现 Basic Auth 认证
- [ ]  处理 HTTPS/SSL 配置

### **Phase 4: 服务发现**

- [ ]  实现服务目录 API 调用（core/sap/service-catalog.ts）
- [ ]  解析服务列表
- [ ]  获取服务元数据（$metadata）
- [ ]  实现服务缓存机制

### **Phase 5: LLM 集成**

- [ ]  实现 Claude API 客户端（core/llm/client.ts）
- [ ]  定义系统提示词（core/llm/prompts.ts）
- [ ]  实现服务匹配逻辑（core/llm/service-matcher.ts）

### **Phase 6: OData 查询**

- [ ]  实现查询构建器（core/odata/query-builder.ts）
- [ ]  实现查询执行器（core/odata/executor.ts）
- [ ]  响应格式化

### **Phase 7: 业务服务层**

- [ ]  实现查询服务（services/query-service.ts）
- [ ]  实现发现服务（services/discovery-service.ts）

### **Phase 8: Web API**

- [ ]  初始化 Fastify 应用
- [ ]  实现健康检查端点
- [ ]  实现查询端点（两步：匹配、执行）
- [ ]  实现服务列表端点

### **Phase 9: 测试与验证**

- [ ]  连接真实 SAP 系统
- [ ]  测试服务发现
- [ ]  测试自然语言匹配
- [ ]  测试完整查询流程

## **六、关键 API 设计**

### **POST /api/query**

**请求：**

json

`{
  "query": "查询本月销售订单"
}`

**响应（需要确认）：**

json

`{
  "sessionId": "uuid",
  "matchedServices": [
    {
      "id": "API_SALES_ORDER_SRV",
      "name": "Sales Order",
      "description": "Sales Order API",
      "confidence": 0.95,
      "reason": "包含销售订单实体，符合查询意图"
    }
  ],
  "requiresConfirmation": true
}`

### **POST /api/query/execute**

**请求：**

json

`{
  "sessionId": "uuid",
  "serviceId": "API_SALES_ORDER_SRV"
}`

**响应：**

json

`{
  "serviceId": "API_SALES_ORDER_SRV",
  "query": {
    "filter": "SalesOrderDate ge '2025-02-01' and SalesOrderDate le '2025-02-28'",
    "top": 100
  },
  "results": [...],
  "count": 42
}`

## **七、验证步骤**

1. **启动服务**

bash

   `npm install
   npm run dev`

1. **测试 SAP 连接**

bash

   `curl http://localhost:3000/api/health`

1. **测试服务发现**

bash

   `curl http://localhost:3000/api/services`

1. **测试自然语言查询**

bash

   `curl -X POST http://localhost:3000/api/query \
     -H "Content-Type: application/json" \
     -d '{"query": "查询本月销售订单"}'`

1. **执行确认的查询**

bash

   `curl -X POST http://localhost:3000/api/query/execute \
     -H "Content-Type: application/json" \
     -d '{"sessionId": "...", "serviceId": "API_SALES_ORDER_SRV"}'`

## **八、关键文件清单**

| **文件路径** | **说明** |
| --- | --- |
| `src/index.ts` | Fastify 应用入口，路由注册 |
| `src/config/index.ts` | 配置加载与验证 |
| `src/core/sap/connector.ts` | SAP HTTP 客户端（Basic Auth） |
| `src/core/sap/service-catalog.ts` | 服务发现与元数据解析 |
| `src/core/llm/client.ts` | Anthropic Claude API 客户端 |
| `src/core/llm/prompts.ts` | 服务匹配提示词模板 |
| `src/core/llm/service-matcher.ts` | LLM 服务匹配逻辑 |
| `src/core/odata/query-builder.ts` | OData 查询字符串构建 |
| `src/core/odata/executor.ts` | OData 请求执行 |
| `src/services/query-service.ts` | 查询业务流程编排 |
| `src/api/routes.ts` | REST API 路由定义 |
| `config/sap.config.json` | SAP 系统配置文件 |

## **九、依赖包**

json

`{
  "dependencies": {
    "@anthropic-ai/sdk": "^0.27.0",
    "axios": "^1.7.0",
    "dotenv": "^16.4.0",
    "fastify": "^4.26.0",
    "@fastify/cors": "^9.0.0",
    "pino": "^9.0.0",
    "uuid": "^10.0.0"
  },
  "devDependencies": {
    "@types/node": "^20.11.0",
    "typescript": "^5.3.0",
    "ts-node": "^10.9.0",
    "nodemon": "^3.0.0"
  }
}`