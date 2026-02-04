const axios = require('axios');

async function test() {
    const baseURL = 'http://localhost:3000';

    try {
        console.log('1. 正在发起意图查询: "查询物料 2144 的库存"');
        const queryResp = await axios.post(`${baseURL}/api/query`, {
            query: '查询物料 2144 的库存情况'
        });

        const sessionId = queryResp.data.sessionId;
        console.log(`   - 获取到 SessionID: ${sessionId}`);

        if (!sessionId) {
            console.error('FAILED: 未能获取到 SessionID');
            return;
        }

        console.log('2. 正在执行 SAP 查询...');
        // 我们强制要求 LLM 生成正确的路径，通过 API 调用
        const executeResp = await axios.post(`${baseURL}/api/query/execute`,
            { serviceId: 'API_MATERIAL_STOCK_SRV' },
            { headers: { 'x-session-id': sessionId } }
        );

        console.log('3. 查询结果 summary:');
        console.log(executeResp.data.summary);

        console.log('4. 原始 URL:');
        console.log(executeResp.data.query.url);

    } catch (error) {
        if (error.response) {
            console.error(`FAILED: 状态码 ${error.response.status}`);
            console.error('响应数据:', JSON.stringify(error.response.data, null, 2));
        } else {
            console.error('FAILED: 连接错误', error.message);
        }
    }
}

test();
