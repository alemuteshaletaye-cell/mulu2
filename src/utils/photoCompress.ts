/**
 * Compresses an uploaded member photo into a crisp square JPEG data URL
 * using aspect-preserving cover cropping biased slightly upward for faces
 * so badge/profile photos are never stretched or distorted and stay well under
 * Firestore's 250KB photoUrl security rule limit.
 */
export function compressSquarePhoto(file: File, size = 320, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ምስሉን ማንበብ አልተቻለም።'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('የምስል ፋይሉ ተበላሽቷል ወይም አይደገፍም።'));
      img.onload = () => {
        const srcW = img.naturalWidth || img.width;
        const srcH = img.naturalHeight || img.height;
        if (!srcW || !srcH) {
          reject(new Error('የምስል መጠን ትክክል አይደለም።'));
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, size, size);

        const aspect = srcW / srcH;
        let sx = 0;
        let sy = 0;
        let sw = srcW;
        let sh = srcH;
        if (aspect > 1) {
          sw = srcH;
          sx = (srcW - sw) / 2;
        } else if (aspect < 1) {
          sh = srcW;
          sy = Math.max(0, (srcH - sh) * 0.18);
        }

        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 220000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.65);
        }
        if (dataUrl.length > 240000) {
          reject(new Error('ምስሉ ከመጠን በላይ ትልቅ ነው፤ እባክዎ ሌላ ቀለል ያለ ፎቶ ይምረጡ።'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
