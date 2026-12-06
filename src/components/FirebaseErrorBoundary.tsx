import React from 'react';
import { ShieldAlert } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class FirebaseErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected Firebase error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh-safe bg-[#06140F] text-[#ECFDF5] flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-lg w-full rounded-2xl bg-[#0B1F18] border border-red-500/35 p-6 space-y-4">
            <div className="flex items-center gap-2 text-red-300 font-semibold">
              <ShieldAlert className="w-5 h-5" />
              <span>সংযোগ বা অনুমতির সমস্যা</span>
            </div>
            <p className="text-xs text-[#93B8AA] leading-relaxed">
              স্টুডিওর সাথে সংযোগ বা অনুমতিতে সমস্যা হয়েছে। নিচের বোতামে আবার চেষ্টা করুন — পেজ রিলোড না করেই ঠিক হওয়ার চেষ্টা করবে।
            </p>
            <p className="text-xs text-[#93B8AA] font-mono-tabular break-words leading-relaxed">
              {this.state.message}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-500 text-[#04120C] font-semibold text-xs cursor-pointer"
              >
                আবার চেষ্টা করুন
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[40px] px-4 rounded-xl bg-[#102A21] border border-emerald-500/25 text-xs text-[#ECFDF5] cursor-pointer"
              >
                আবার খুলুন
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
