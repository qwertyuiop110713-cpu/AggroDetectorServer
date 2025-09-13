const express = require('express');
const axios = require('axios');
require('dotenv').config();

const app = express();
app.use(express.json());

app.post('/classify', async (req, res) => {
  const { title, description, price } = req.body;
  if (!title && !description) return res.status(400).json({ error: 'missing text' });

  const content = `다음 중고 매물 정보를 보고, 이 매물이 '가격 어그로(낚시 매물)'일 확률을 0~1 사이 숫자로 정확히 세 가지 값으로 출력해줘. 1) "p_yes": 확실히 어그로일 확률, 2) "p_maybe": 어그로일 수도 있는 확률, 3) "p_non": 어그로 아님 확률. 출력은 항상 JSON 하나의 객체만 한 줄로, 추가 설명 없이, 예: {\"p_yes\":0.12,\"p_maybe\":0.05,\"p_non\":0.83}\n\n제목:\n${title}\n\n설명:\n${description}\n\n표시가격:\n${price}\n\n주의: 세 값의 합이 1.0에 가깝게 출력해야 하고, 추가 텍스트는 절대 출력하지 마.`;

  try {
    const resp = await axios.post('https://api.openai.com/v1/chat/completions', {
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content }],
      temperature: 0.0,
      max_tokens: 200
    }, {
      headers: {
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
        'Content-Type': 'application/json'
      }
    });

    const raw = resp.data.choices[0].message.content.trim();

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      console.error('JSON parse failed, fallback to rule-based');
      const low = /\b(낚시|사기|바보|눈속임)\b/;
      const yes = low.test((title + ' ' + description).toLowerCase()) ? 0.8 : 0.05;
      parsed = { p_yes: yes, p_maybe: 0.1, p_non: 1 - yes - 0.1 };
    }

    const p_yes = Number(parsed.p_yes) || 0;
    const p_maybe = Number(parsed.p_maybe) || 0;
    const p_non = Number(parsed.p_non) || 0;
    const total = p_yes + p_maybe + p_non || 1;

    res.json({ p_yes: p_yes / total, p_maybe: p_maybe / total, p_non: p_non / total });

  } catch (err) {
    console.error(err.response?.data || err.message);
    res.status(500).json({ error: 'classification failed' });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log('aggro classifier running on', port));
