import wave
import math
import struct
import os

# Parameters
frequency = 880  # Hz (A5)
duration = 0.5   # seconds
sample_rate = 44100
amplitude = 16000 # 16-bit audio
file_path = "public/sounds/beep.wav"

num_samples = int(sample_rate * duration)

# Ensure directory exists
os.makedirs(os.path.dirname(file_path), exist_ok=True)

with wave.open(file_path, 'w') as wav_file:
    wav_file.setnchannels(1)  # Mono
    wav_file.setsampwidth(2)  # 2 bytes per sample (16-bit)
    wav_file.setframerate(sample_rate)
    
    for i in range(num_samples):
        # Sine wave
        value = int(amplitude * math.sin(2 * math.pi * frequency * i / sample_rate))
        # Decay (fade out)
        if i > num_samples * 0.8:
            decay = 1 - ((i - num_samples * 0.8) / (num_samples * 0.2))
            value = int(value * decay)
            
        data = struct.pack('<h', value)
        wav_file.writeframes(data)

print(f"Generated {file_path}")
