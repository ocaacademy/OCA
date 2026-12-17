/* OCA Staff Portal Camera & Fallback Photo Capture Module (v558) */
(function (global) {
  'use strict';
  function _get(k) { return global._ocaCamCtx ? global._ocaCamCtx.get(k) : undefined; }
  function _set(k, v) { if (global._ocaCamCtx) global._ocaCamCtx.set(k, v); }
  // Mirror Webcam & Camera Controller
  function triggerDeviceCamera() {
    const fileInput = document.getElementById('fileFallback');
    if (fileInput) fileInput.click();
  }
  function toggleWebcam() {
    if (_get('cameraActive')) {
      shutWebcam();
    } else {
      launchWebcam();
    }
  }
  function applyCameraZoom(val) {
    _set('zoom', Math.max(1.0, Math.min(3.0, parseFloat(val) || 1.0)));
    const slider = document.getElementById('rngCamZoom');
    const label = document.getElementById('lblCamZoomVal');
    if (slider) slider.value = _get('zoom').toFixed(1);
    if (label) label.textContent = `${_get('zoom').toFixed(1)}x`;
    // Hardware PTZ Zoom (if supported)
    if (_get('mediaStream')) {
      const videoTrack = _get('mediaStream').getVideoTracks()[0];
      if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
        const capabilities = videoTrack.getCapabilities();
        if (capabilities && capabilities.zoom) {
          try {
            const minZoom = capabilities.zoom.min || 1;
            const maxZoom = capabilities.zoom.max || 3;
            const targetZoom = minZoom + (_get('zoom') - 1.0) * ((maxZoom - minZoom) / 2.0);
            videoTrack.applyConstraints({
              advanced: [{ zoom: Math.min(maxZoom, Math.max(minZoom, targetZoom)) }]
            }).catch(() => {});
          } catch (_) {}
        }
      }
    }
    // Universal CSS Digital Zoom (Preserving Mirror View scaleX(-1))
    const vid = document.getElementById('liveWebcam');
    if (vid) {
      const mirror = _get('facing') !== 'environment' ? 'scaleX(-1) ' : '';
      vid.style.transform = `${mirror}scale(${_get('zoom')})`;
      vid.style.webkitTransform = `${mirror}scale(${_get('zoom')})`;
      vid.style.transformOrigin = 'center center';
    }
  }
  function setCameraZoom(val) {
    applyCameraZoom(val);
  }
  function adjustCameraZoom(delta) {
    applyCameraZoom(_get('zoom') + delta);
  }
  function resetCameraZoom() {
    applyCameraZoom(1.0);
  }
  function switchEnrollCameraFacing() {
    _set('facing', _get('facing') === 'user' ? 'environment' : 'user');
    if (_get('cameraActive')) {
      shutWebcam();
      launchWebcam();
    }
  }
  let _launchingWebcam = false;
  let _webcamReqSeq = 0;
  function launchWebcam() {
    if (_launchingWebcam) return;
    const vid = document.getElementById('liveWebcam');
    const placeholder = document.getElementById('camPlaceholder');
    const snapBtn = document.getElementById('btnSnapPhoto');
    const toggleText = document.getElementById('btnCamText');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showRightToast('ไม่พบอุปกรณ์กล้อง', 'กำลังเปิดกล้องถ่ายภาพจากอุปกรณ์/มือถือของคุณ...', '');
      triggerDeviceCamera();
      return;
    }
    _launchingWebcam = true;
    const reqSeq = ++_webcamReqSeq;
    const startStream = (constraints) => {
      return navigator.mediaDevices.getUserMedia(constraints)
        .then(stream => {
          if (reqSeq !== _webcamReqSeq || !vid) {
            if (reqSeq === _webcamReqSeq) _launchingWebcam = false;
            try { stream.getTracks().forEach(t => t.stop()); } catch (_) {}
            return;
          }
          _launchingWebcam = false;
          const prevS = _get('mediaStream');
          if (prevS && typeof prevS.getTracks === 'function') prevS.getTracks().forEach(t => t.stop());
          _set('mediaStream', stream);
          vid.srcObject = stream;
          vid.muted = true;
          vid.setAttribute('playsinline', 'true');
          vid.setAttribute('autoplay', 'true');
          vid.style.display = 'block';
          if (placeholder) placeholder.style.display = 'none';
          _set('cameraActive', true);
          try {
            const playPromise = vid.play();
            if (playPromise && playPromise.catch) {
              playPromise.catch(e => console.warn('vid.play:', e));
            }
          } catch (_) {}
          if (snapBtn) {
            snapBtn.style.display = 'inline-flex';
            snapBtn.disabled = false;
          }
          const flipBtnEl = document.getElementById('btnFlipEnrollCam');
          if (flipBtnEl) flipBtnEl.style.display = 'inline-flex';
          if (toggleText) toggleText.textContent = 'ปิดกล้อง (Close Camera)';
          const zoomBox = document.getElementById('camZoomControls');
          if (zoomBox) zoomBox.style.display = 'flex';
          applyCameraZoom(1.0);
          showRightToast('กล้องพร้อมใช้งาน', 'โหมดส่องกระจกเสมือน (Mirrored View)', '');
        });
    };
    // พยายามเปิดกล้องหน้าก่อน หาก Overconstrained จึงถอยไปใช้ generic video: true
    startStream({ video: { facingMode: _get('facing'), width: { ideal: 1280 }, height: { ideal: 720 } } })
      .catch(err => {
        if (reqSeq !== _webcamReqSeq) return;
        // หากเกิดจากสิทธิ์เบราว์เซอร์หรือ Permissions Policy ใน iframe ห้าม retry ให้ fallback ทันที
        const isPolicyOrPermission = err.name === 'NotAllowedError' || err.name === 'SecurityError' ||
          (err.message && (err.message.includes('policy') || err.message.includes('not allowed') || err.message.includes('denied')));
        if (isPolicyOrPermission) {
          throw err;
        }
        console.warn('Optimal camera constraint failed, retrying generic video...', err);
        return startStream({ video: true });
      })
      .catch(err => {
        if (reqSeq !== _webcamReqSeq) return;
        _launchingWebcam = false;
        const isPolicyOrPermission = err.name === 'NotAllowedError' || err.name === 'SecurityError' ||
          (err.message && (err.message.includes('policy') || err.message.includes('not allowed') || err.message.includes('denied')));
        if (placeholder) {
          placeholder.innerHTML =
            '<i class="fa-solid fa-camera-rotate" style="font-size:32px; color:var(--color-gold); margin-bottom:8px; display:inline-block;"></i>' +
            '<div style="font-size:13px; font-weight:700; color:var(--text-main);">กล้องสดถูกจำกัดสิทธิ์ใน iframe</div>' +
            '<div style="font-size:12px; color:var(--color-gold-light); margin-top:4px; line-height:1.4;">คลิก <i class="fa-solid fa-lock"></i> ที่แถบ URL เพื่อ "อนุญาตกล้อง" หรือใช้ปุ่มด้านล่างเพื่อถ่ายรูป</div>';
        }
        if (isPolicyOrPermission) {
          console.info('Camera stream restricted by document permissions policy. Falling back to native device camera / file input.');
          showRightToast('เปิดกล้องถ่ายภาพบนอุปกรณ์', 'กำลังเปิดกล้องถ่ายภาพบนอุปกรณ์ของคุณ...', '');
        } else {
          console.warn('WebRTC getUserMedia error:', err);
          showRightToast('เปิดกล้องถ่ายภาพ', 'กำลังเปิดกล้องถ่ายภาพบนโทรศัพท์/อุปกรณ์ของคุณ...', '');
        }
        triggerDeviceCamera();
      });
  }
  function shutWebcam() {
    _webcamReqSeq += 1;
    _launchingWebcam = false;
    if (_get('mediaStream')) {
      _get('mediaStream').getTracks().forEach(track => track.stop());
      _set('mediaStream', null);
    }
    const vid = document.getElementById('liveWebcam');
    const placeholder = document.getElementById('camPlaceholder');
    const snapBtn = document.getElementById('btnSnapPhoto');
    const toggleText = document.getElementById('btnCamText');
    if (vid) { vid.srcObject = null; vid.style.display = 'none'; }
    if (!_get('photoDataUri') && placeholder) placeholder.style.display = 'block';
    _set('cameraActive', false);
    if (snapBtn) {
      snapBtn.disabled = true;
      snapBtn.style.display = 'none';
    }
    const flipBtnEl = document.getElementById('btnFlipEnrollCam');
    if (flipBtnEl) flipBtnEl.style.display = 'none';
    const zoomBox = document.getElementById('camZoomControls');
    if (zoomBox) zoomBox.style.display = 'none';
    applyCameraZoom(1.0);
    if (toggleText) toggleText.textContent = 'เปิดกล้องสด';
  }
  function takeSnapshot() {
    if (!_get('cameraActive')) return;
    const vid = document.getElementById('liveWebcam');
    const canvas = document.getElementById('snapCanvas');
    const preview = document.getElementById('capturedPreview');
    const overlay = document.getElementById('enrollPhotoAiOverlay');
    if (overlay) overlay.style.display = 'flex';
    const vw = vid.videoWidth || 640;
    const vh = vid.videoHeight || 480;
    const z = Math.max(1.0, _get('zoom') || 1.0);
    const targetVw = Math.min(vw, Math.round((vh * 3) / 4));
    const targetVh = Math.min(vh, Math.round((targetVw * 4) / 3));
    const sw = targetVw / z;
    const sh = targetVh / z;
    const sx = (vw - sw) / 2;
    const sy = (vh - sh) / 2;
    canvas.width = 600;
    canvas.height = 800;
    const ctx = canvas.getContext('2d');
    ctx.save();
    if (_get('facing') !== 'environment') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(vid, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    ctx.restore();
    const rawSnapUri = canvas.toDataURL('image/jpeg', 0.88);
    if (typeof applyPhotoBackgroundMaroonForEnroll === 'function') {
      applyPhotoBackgroundMaroonForEnroll(rawSnapUri);
    } else {
      _set('photoDataUri', rawSnapUri);
      applyCapturedPhoto(_get('photoDataUri'));
    }
  }
  function applyCapturedPhoto(dataUri, msg = 'บันทึกภาพถ่ายนักศึกษาเรียบร้อย') {
    _set('photoDataUri', dataUri);
    const preview = document.getElementById('capturedPreview');
    if (preview) {
      preview.src = _get('photoDataUri');
      preview.style.display = 'block';
    }
    const placeholder = document.getElementById('camPlaceholder');
    if (placeholder) placeholder.style.display = 'none';
    const vid = document.getElementById('liveWebcam');
    if (vid) vid.style.display = 'none';
    const retakeBtn = document.getElementById('btnRetake');
    if (retakeBtn) retakeBtn.style.display = 'inline-flex';
    const snapBtn = document.getElementById('btnSnapPhoto');
    if (snapBtn) snapBtn.style.display = 'none';
    // Update Live CR80 Smart Card Preview Avatars (Landscape & Portrait)
    const frontPhoto = document.getElementById('cardFrontPhoto');
    const frontPhotoFb = document.getElementById('cardFrontPhotoFallback');
    if (frontPhoto) {
      frontPhoto.src = _get('photoDataUri');
      frontPhoto.style.display = 'block';
      if (frontPhotoFb) frontPhotoFb.style.display = 'none';
    }
    const frontPhotoPort = document.getElementById('cardFrontPhotoPort');
    const frontPhotoPortFb = document.getElementById('cardFrontPhotoPortFallback');
    if (frontPhotoPort) {
      frontPhotoPort.src = _get('photoDataUri');
      frontPhotoPort.style.display = 'block';
      if (frontPhotoPortFb) frontPhotoPortFb.style.display = 'none';
    }
    shutWebcam();
    showRightToast('ถ่ายภาพสำเร็จ', msg, '✓');
  }
  function retakePhoto() {
    _set('photoDataUri', '');
    window._enrollRawPhotoDataUri = '';
    window._enrollProcessedPhotoDataUri = '';
    window._enrollPhotoUseOriginal = false;
    const btnEnrollOrig = document.getElementById('btnToggleEnrollPhotoOriginal');
    if (btnEnrollOrig) btnEnrollOrig.style.display = 'none';
    const lblEnrollOrig = document.getElementById('lblEnrollPhotoAiStatus');
    if (lblEnrollOrig) lblEnrollOrig.style.display = 'none';
    const preview = document.getElementById('capturedPreview');
    if (preview) {
      preview.src = '';
      const realBox = document.getElementById('boxEnrollPhotoRealSystemPreview');
      const realImg = document.getElementById('imgEnrollPhotoRealSystem');
      if (realBox) realBox.style.display = 'none';
      if (realImg) realImg.src = '';
      preview.style.display = 'none';
    }
    const retakeBtn = document.getElementById('btnRetake');
    if (retakeBtn) retakeBtn.style.display = 'none';
    const fileInput = document.getElementById('fileFallback');
    if (fileInput) fileInput.value = '';
    launchWebcam();
  }
  function handleFallbackUpload(event) {
    const inputEl = event && event.target;
    const file = inputEl && inputEl.files ? inputEl.files[0] : null;
    if (!file) return;
    if (!/^image\//i.test(file.type || '')) {
      showToast('ไฟล์ไม่รองรับ', 'กรุณาเลือกไฟล์รูปภาพ (JPG, PNG, WEBP) เท่านั้น', 'warning');
      if (inputEl) inputEl.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast('ไฟล์มีขนาดใหญ่เกินไป', 'กรุณาเลือกไฟล์รูปภาพขนาดไม่เกิน 10 MB', 'warning');
      if (inputEl) inputEl.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onerror = function() {
      showToast('อ่านไฟล์ไม่สำเร็จ', 'ไม่สามารถอ่านไฟล์รูปภาพได้ กรุณาลองใหม่', 'error');
      if (inputEl) inputEl.value = '';
    };
    reader.onload = function(e) {
      const img = new Image();
      img.onerror = function() {
        showToast('ไฟล์รูปภาพเสียหาย', 'ไม่สามารถโหลดรูปภาพนี้ได้ กรุณาเลือกไฟล์อื่น', 'error');
        if (inputEl) inputEl.value = '';
      };
      img.onload = function() {
        const maxDim = 800;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const dataUri = canvas.toDataURL('image/jpeg', 0.94);
      if (typeof applyPhotoBackgroundMaroonForEnroll === 'function') {
        applyPhotoBackgroundMaroonForEnroll(dataUri);
      } else {
        applyCapturedPhoto(dataUri, file.name);
      }
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }
  global.OcaCameraCapture = {
    triggerDeviceCamera,
    toggleWebcam,
    applyCameraZoom,
    setCameraZoom,
    adjustCameraZoom,
    resetCameraZoom,
    switchEnrollCameraFacing,
    launchWebcam,
    shutWebcam,
    takeSnapshot,
    applyCapturedPhoto,
    retakePhoto,
    handleFallbackUpload
  };
})(window);
