const fs = require('fs');
const path = require('path');

// Parameters
const sampleRate = 44100;
const duration = 0.5;
const frequency = 880;
const volume = 0.5;

const numSamples = sampleRate * duration;
const bytesPerSample = 2;
const blockAlign = bytesPerSample;
const byteRate = sampleRate * blockAlign;
const dataSize = numSamples * blockAlign;
const fileSize = 36 + dataSize;

const buffer = Buffer.alloc(fileSize + 8);

// WAV Header
buffer.write('RIFF', 0);
buffer.writeUInt32LE(fileSize, 4);
buffer.write('WAVE', 8);
buffer.write('fmt ', 12);
buffer.writeUInt32LE(16, 16); // Subchunk1Size (16 for PCM)
buffer.writeUInt16LE(1, 20);  // AudioFormat (1 for PCM)
buffer.writeUInt16LE(1, 22);  // NumChannels (1 for Mono)
buffer.writeUInt32LE(sampleRate, 24);
buffer.writeUInt32LE(byteRate, 28);
buffer.writeUInt16LE(blockAlign, 32);
buffer.writeUInt16LE(16, 34); // BitsPerSample
buffer.write('data', 36);
buffer.writeUInt32LE(dataSize, 40);

// Data
for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sample = Math.sin(2 * Math.PI * frequency * t);

    // Apply decay (fade out)
    if (i > numSamples * 0.8) {
        const decay = 1 - ((i - numSamples * 0.8) / (numSamples * 0.2));
        sample *= decay;
    }

    // Scale to 16-bit
    sample = Math.max(-1, Math.min(1, sample));
    const intSample = sample < 0 ? sample * 32768 : sample * 32767;
    buffer.writeInt16LE(Math.floor(intSample * volume), 44 + i * 2);
}

const outputPath = path.join(__dirname, 'public', 'sounds', 'beep.wav');
fs.writeFileSync(outputPath, buffer);

console.log(`✅ Generated ${outputPath}`);
