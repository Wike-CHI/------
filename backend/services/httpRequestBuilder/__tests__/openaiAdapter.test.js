const assert = require('assert');
const openaiContent = require('../adapters/content/openai');
const openaiResponse = require('../adapters/response/openai');

describe('OpenAI adapters', () => {
  it('content adapter should normalize text/dataURL/base64/http', () => {
    const base64 = 'VGhpcyBpcyBhIHRlc3QgYmFzZTY0IHN0cmluZw==';
    const parts = [
      { type: 'text', text: 'hello' },
      { image_url: { url: 'https://example.com/img.png' } },
      { url: 'https://example.com/a.jpg' },
      { type: 'image_url', image_url: { url: `data:image/png;base64,${base64}` } },
      { data: base64 }, // raw base64
    ];
    const normalized = openaiContent.transformContent(parts);
    assert.equal(normalized.length, parts.length);
    assert.equal(normalized[0].type, 'text');
    assert.equal(normalized[1].image_url.url, 'https://example.com/img.png');
    assert.equal(normalized[2].image_url.url, 'https://example.com/a.jpg');
    assert.ok(normalized[3].image_url.url.startsWith('data:image/png;base64,'));
    assert.ok(normalized[4].image_url.url.startsWith('data:image/jpeg;base64,'));
  });

  it('response adapter should extract images from choices/message', () => {
    const resp = {
      choices: [
        {
          message: {
            images: [{ image_url: { url: 'https://example.com/1.png' } }],
            content: 'data:image/png;base64,AAAA',
          },
        },
      ],
    };
    const images = openaiResponse.extractImages(resp);
    assert.ok(images.includes('https://example.com/1.png'));
    assert.ok(images.includes('data:image/png;base64,AAAA'));
  });
});

